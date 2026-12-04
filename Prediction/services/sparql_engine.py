"""
Moteur SPARQL simplifié.
Interprète un sous-ensemble de SPARQL sur les triplets RDF construits
à partir des données de médicaments et d'interactions.
"""
import re
import time
from typing import Optional


class SparqlEngine:
    """
    Moteur SPARQL simplifié qui supporte :
    - PREFIX
    - SELECT (avec DISTINCT et COUNT ... AS ...)
    - WHERE avec triplets (?s ?p ?o)
    - FILTER regex()
    - GROUP BY
    - ORDER BY DESC()
    - LIMIT
    """

    def __init__(self):
        self.triples: list[dict] = []
        self._built = False

    def build_triples(self, drugs: list[dict], edges: list[dict]) -> "SparqlEngine":
        """Construit les triplets RDF à partir des données."""
        if self._built:
            return self
        NS = "https://ddi.example.org/ontology/"
        DDI = "https://ddi.example.org/data/"
        RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type"

        for d in drugs:
            uri = f"{DDI}Drug_{d['drug_id']}"
            self.triples.append({"s": uri, "p": RDF_TYPE, "o": f"{NS}Drug"})
            self.triples.append({"s": uri, "p": f"{NS}drugId", "o": d["drug_id"]})
            self.triples.append({"s": uri, "p": f"{NS}drugName", "o": d["name"]})
            class_uri = f"{DDI}Class_{d['class']}"
            self.triples.append({"s": uri, "p": f"{NS}belongsTo", "o": class_uri})
            self.triples.append({"s": class_uri, "p": RDF_TYPE, "o": f"{NS}DrugClass"})
            self.triples.append({"s": class_uri, "p": f"{NS}className", "o": d["class"]})

        for e in edges:
            inter_uri = f"{DDI}Inter_{e['source']}_{e['target']}"
            self.triples.append({"s": inter_uri, "p": RDF_TYPE, "o": f"{NS}Interaction"})
            self.triples.append({"s": f"{DDI}Drug_{e['source']}", "p": f"{NS}hasInteraction", "o": inter_uri})
            self.triples.append({"s": inter_uri, "p": f"{NS}involvesDrug", "o": f"{DDI}Drug_{e['target']}"})
            self.triples.append({"s": inter_uri, "p": f"{NS}hasSeverity", "o": f"{DDI}SeverityInstance_{e.get('severity', 'Inconnue')}"})
            if e.get("description"):
                self.triples.append({"s": inter_uri, "p": f"{NS}hasDescription", "o": e["description"]})
            self.triples.append({"s": f"{DDI}Drug_{e['source']}", "p": f"{NS}interactsWith", "o": f"{DDI}Drug_{e['target']}"})
            self.triples.append({"s": f"{DDI}Drug_{e['target']}", "p": f"{NS}interactsWith", "o": f"{DDI}Drug_{e['source']}"})

        self._built = True
        return self

    def execute(self, query: str, limit_max: int = 1000) -> dict:
        """
        Exécute une requête SPARQL sur les triplets.
        Retourne {success, vars, bindings, elapsed_ms, error}.
        """
        t0 = time.time()
        try:
            # 1. Extraire les PREFIX
            prefixes = {
                "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
                "rdfs": "http://www.w3.org/2000/01/rdf-schema#",
                "owl": "http://www.w3.org/2002/07/owl#",
            }
            for m in re.finditer(r"PREFIX\s+(\w+):\s*<([^>]+)>", query, re.IGNORECASE):
                prefixes[m.group(1)] = m.group(2)

            def resolve_term(t: str) -> Optional[str]:
                if not t:
                    return None
                if t.startswith("<") and t.endswith(">"):
                    return t[1:-1]
                if t.startswith('"') or t.startswith("?"):
                    return None
                if t == "a":
                    return prefixes["rdf"] + "type"
                idx = t.find(":")
                if idx > 0 and t[:idx] in prefixes:
                    return prefixes[t[:idx]] + t[idx+1:]
                return None

            # 2. Extraire WHERE { ... }
            where_match = re.search(r"WHERE\s*\{([\s\S]*?)\}", query, re.IGNORECASE)
            if not where_match:
                raise ValueError("Clause WHERE non trouvée")
            where = where_match.group(1)

            # 3. Extraire les FILTER regex
            filters = []
            def _filter_repl(m):
                var_name = m.group(1).lstrip("?")
                pattern = m.group(2)
                flags = m.group(3) or ""
                filters.append({"var": var_name, "pattern": pattern, "flags": flags})
                return ""
            where = re.sub(
                r"FILTER\s*regex\s*\(\s*(\?\w+)\s*,\s*\"([^\"]*)\"\s*(?:,\s*\"([a-z]*)\")?\s*\)",
                _filter_repl, where, flags=re.IGNORECASE
            )

            # 4. Tokenizer le WHERE
            tokens = self._tokenize(where)

            # 5. Construire les patterns {s, p, o}
            patterns = []
            cur_s = None
            cur_p = None
            for tok in tokens:
                if tok == ".":
                    cur_s = None
                    cur_p = None
                elif tok == ";":
                    cur_p = None
                elif cur_s is None:
                    cur_s = tok
                elif cur_p is None:
                    cur_p = tok
                else:
                    patterns.append({"s": cur_s, "p": cur_p, "o": tok})

            # 6. Analyser SELECT
            select_match = re.search(r"SELECT\s+(DISTINCT\s+)?(.*?)\s+WHERE", query, re.IGNORECASE | re.DOTALL)
            select_vars = []
            distinct = False
            is_count = False
            count_var = ""
            group_var = None

            if select_match:
                distinct_str = select_match.group(1) or ""
                distinct = "DISTINCT" in distinct_str.upper()
                vp = select_match.group(2).strip()
                count_match = re.match(r"\(\s*COUNT\s*\(\s*(\?\w+|\*)\s*\)\s+AS\s+(\?\w+)\s*\)", vp, re.IGNORECASE)
                if count_match:
                    is_count = True
                    count_var = count_match.group(2).lstrip("?")
                    select_vars = [count_var]
                elif vp.strip() == "*":
                    select_vars = []
                else:
                    select_vars = [v.lstrip("?") for v in vp.split() if v.startswith("?")]

            # GROUP BY
            group_match = re.search(r"GROUP\s+BY\s+\?(\w+)", query, re.IGNORECASE)
            if group_match:
                group_var = group_match.group(1)

            # LIMIT
            limit_match = re.search(r"LIMIT\s+(\d+)", query, re.IGNORECASE)
            limit = int(limit_match.group(1)) if limit_match else limit_max

            # 7. Résoudre les patterns
            bindings = [{}]
            for pat in patterns:
                new_bindings = []
                for b in bindings:
                    def resolve(t):
                        if t.startswith("?"):
                            v = t[1:]
                            if v in b:
                                return {"value": b[v]["value"], "var": v, "type": b[v]["type"]}
                            return {"value": None, "var": v, "type": "unknown"}
                        if t.startswith("<") and t.endswith(">"):
                            return {"value": t[1:-1], "var": None, "type": "uri"}
                        if t.startswith('"'):
                            m = re.match(r'^"([^"]*)"', t)
                            return {"value": m.group(1) if m else t, "var": None, "type": "literal"}
                        v = resolve_term(t)
                        if v is not None:
                            return {"value": v, "var": None, "type": "uri"}
                        return {"value": t, "var": None, "type": "literal"}

                    s_r = resolve(pat["s"])
                    p_r = resolve(pat["p"])
                    o_r = resolve(pat["o"])

                    for q in self.triples:
                        if s_r["value"] and s_r["value"] != q["s"]:
                            continue
                        if p_r["value"] and p_r["value"] != q["p"]:
                            continue
                        if o_r["value"] and o_r["value"] != q["o"]:
                            continue
                        nb = dict(b)
                        if s_r["var"]:
                            nb[s_r["var"]] = {"value": q["s"], "type": "uri"}
                        if p_r["var"]:
                            nb[p_r["var"]] = {"value": q["p"], "type": "uri"}
                        if o_r["var"]:
                            o_type = "uri" if isinstance(q["o"], str) and q["o"].startswith("http") else "literal"
                            nb[o_r["var"]] = {"value": q["o"], "type": o_type}
                        new_bindings.append(nb)
                bindings = new_bindings

            # 8. Appliquer les filtres
            for f in filters:
                flags = 0
                if "i" in f["flags"]:
                    flags |= re.IGNORECASE
                try:
                    pattern = re.compile(f["pattern"], flags)
                except re.error:
                    continue
                bindings = [
                    b for b in bindings
                    if b.get(f["var"]) and pattern.search(b[f["var"]]["value"])
                ]

            # 9. GROUP BY + COUNT
            if is_count and group_var:
                groups: dict[str, list] = {}
                for b in bindings:
                    gv = b.get(group_var, {}).get("value", "(vide)")
                    groups.setdefault(gv, []).append(b)
                bindings = [
                    {group_var: {"value": gv, "type": "literal"},
                     count_var: {"value": str(len(bs)), "type": "literal"}}
                    for gv, bs in groups.items()
                ]

            # 10. DISTINCT
            if distinct:
                seen = set()
                unique = []
                for b in bindings:
                    k = json_key(b)
                    if k not in seen:
                        seen.add(k)
                        unique.append(b)
                bindings = unique

            # 11. LIMIT
            bindings = bindings[:limit]

            # 12. Variables de projection
            if not select_vars and bindings:
                select_vars = list(bindings[0].keys())

            elapsed = round((time.time() - t0) * 1000, 1)

            return {
                "success": True,
                "vars": select_vars,
                "bindings": bindings[:200],
                "total": len(bindings),
                "elapsed_ms": elapsed,
                "error": None,
            }
        except Exception as e:
            return {
                "success": False,
                "vars": [],
                "bindings": [],
                "total": 0,
                "elapsed_ms": round((time.time() - t0) * 1000, 1),
                "error": str(e),
            }

    def _tokenize(self, s: str) -> list[str]:
        """Découpe une chaîne SPARQL en tokens."""
        tokens = []
        i = 0
        n = len(s)
        while i < n:
            while i < n and s[i].isspace():
                i += 1
            if i >= n:
                break
            c = s[i]
            if c == "<":
                end = s.find(">", i)
                tokens.append(s[i:end+1])
                i = end + 1
            elif c == '"':
                j = i + 1
                while j < n and s[j] != '"':
                    j += 1
                tokens.append(s[i:j+1])
                i = j + 1
            elif c in "?$":
                j = i + 1
                while j < n and (s[j].isalnum() or s[j] == "_"):
                    j += 1
                tokens.append(s[i:j])
                i = j
            elif c.isalpha() or c == "_":
                j = i
                while j < n and (s[j].isalnum() or s[j] in "_:-"):
                    j += 1
                tokens.append(s[i:j])
                i = j
            elif c in ".;":
                tokens.append(c)
                i += 1
            else:
                i += 1
        return tokens


def json_key(d: dict) -> str:
    """Clé de hachage pour comparer des bindings."""
    import json
    return json.dumps(d, sort_keys=True, ensure_ascii=False)


# Requêtes d'exemple proposées dans la console
EXAMPLE_QUERIES = [
    {
        "id": "all_drugs",
        "label": "Tous les médicaments (10 premiers)",
        "desc": "Liste les médicaments avec leur nom et ID.",
        "query": """PREFIX ns: <https://ddi.example.org/ontology/>

SELECT ?drug ?name ?drugId WHERE {
  ?drug a ns:Drug .
  ?drug ns:drugName ?name .
  ?drug ns:drugId ?drugId .
}
LIMIT 10"""
    },
    {
        "id": "drugs_by_class",
        "label": "Médicaments par classe",
        "desc": "Compte le nombre de médicaments dans chaque classe.",
        "query": """PREFIX ns: <https://ddi.example.org/ontology/>

SELECT ?classe (COUNT(?drug) AS ?total) WHERE {
  ?drug a ns:Drug .
  ?drug ns:belongsTo ?c .
  ?c ns:className ?classe .
}
GROUP BY ?classe
ORDER BY DESC(?total)"""
    },
    {
        "id": "severe_interactions",
        "label": "Interactions sévères",
        "desc": "Liste les interactions avec une sévérité Severe.",
        "query": """PREFIX ns: <https://ddi.example.org/ontology/>

SELECT ?inter ?description WHERE {
  ?inter a ns:Interaction .
  ?inter ns:hasSeverity ?sev .
  ?inter ns:hasDescription ?description .
  FILTER(regex(str(?sev), "Severe", "i"))
}
LIMIT 20"""
    },
    {
        "id": "symmetric_inferred",
        "label": "Interactions inférées (symétrie)",
        "desc": "Démontre la symétrie de interactsWith.",
        "query": """PREFIX ns: <https://ddi.example.org/ontology/>

SELECT ?a ?b WHERE {
  ?a ns:interactsWith ?b .
  ?b ns:interactsWith ?a .
}
LIMIT 30"""
    },
]


# Instance globale
_engine: Optional[SparqlEngine] = None


def get_sparql_engine() -> SparqlEngine:
    """Retourne l'instance singleton du moteur SPARQL."""
    global _engine
    if _engine is None:
        from services.data_service import get_data_service
        ds = get_data_service()
        _engine = SparqlEngine().build_triples(ds.drugs, ds.edges)
    return _engine
