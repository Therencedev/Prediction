"""
Service de chargement et de requêtage des données.
Centralise l'accès aux médicaments, interactions et prédictions.
"""
import json
import os
from typing import Optional


class DataService:
    """
    Charge en mémoire les fichiers JSON (médicaments, interactions,
    prédictions, métriques, SHACL) et expose des méthodes de recherche.
    """

    def __init__(self, data_dir: str):
        self.data_dir = data_dir
        self.drugs: list[dict] = []
        self.all_drugs: list[dict] = []
        self.edges: list[dict] = []
        self.predictions: list[dict] = []
        self.metrics: dict = {}
        self.shacl: dict = {}
        self.embeddings_2d: list = []
        self.dataset_card: dict = {}
        self.pipeline_summary: dict = {}
        self._loaded = False

    def load(self) -> "DataService":
        """Charge tous les fichiers JSON en mémoire."""
        if self._loaded:
            return self
        self.drugs = self._load("drugs.json", default=[])
        self.all_drugs = self._load("all_drugs.json", default=self.drugs)
        self.edges = self._load("edges.json", default=[])
        self.predictions = self._load("predictions.json", default=[])
        self.metrics = self._load("metrics.json", default={})
        self.shacl = self._load("shacl.json", default={"conforms": True, "violations_count": 0})
        self.embeddings_2d = self._load("embeddings_2d.json", default=[])
        self.dataset_card = self._load("dataset_card.json", default={})
        self.pipeline_summary = self._load("pipeline_summary.json", default={})
        self._loaded = True
        return self

    def _load(self, filename: str, default=None):
        """Charge un fichier JSON depuis le dossier data/."""
        path = os.path.join(self.data_dir, filename)
        if not os.path.exists(path):
            return default
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, OSError):
            return default

    # === Médicaments ===
    def get_drug(self, drug_id: str) -> Optional[dict]:
        """Retourne un médicament par son identifiant DrugBank."""
        drug_id = drug_id.upper()
        for d in self.all_drugs:
            if d.get("drug_id") == drug_id:
                return d
        return None

    def search_drugs(self, query: str, limit: int = 20) -> list[dict]:
        """Recherche un médicament par nom, ID ou classe."""
        q = query.lower().strip()
        if not q:
            return []
        results = []
        for d in self.all_drugs:
            if (q in d.get("name", "").lower() or
                q in d.get("drug_id", "").lower() or
                q in d.get("class", "").lower()):
                results.append(d)
                if len(results) >= limit:
                    break
        return results

    def class_distribution(self) -> list[tuple[str, int]]:
        """Retourne la répartition des médicaments par classe (triée)."""
        class_map: dict[str, int] = {}
        for d in self.all_drugs:
            c = d.get("class", "Autres")
            class_map[c] = class_map.get(c, 0) + 1
        return sorted(class_map.items(), key=lambda x: -x[1])

    def unique_classes(self) -> list[str]:
        """Retourne la liste des classes pharmacologiques uniques."""
        seen = []
        for d in self.all_drugs:
            c = d.get("class", "")
            if c and c not in seen:
                seen.append(c)
        return seen

    # === Interactions ===
    def get_interaction(self, drug_a: str, drug_b: str) -> Optional[dict]:
        """Recherche une interaction documentée entre deux médicaments."""
        a = drug_a.upper()
        b = drug_b.upper()
        for e in self.edges:
            if (e.get("source") == a and e.get("target") == b) or \
               (e.get("source") == b and e.get("target") == a):
                return e
        return None

    def get_drug_interactions(self, drug_id: str, limit: int = 30) -> list[dict]:
        """Retourne toutes les interactions d'un médicament."""
        drug_id = drug_id.upper()
        results = []
        for e in self.edges:
            if e.get("source") == drug_id or e.get("target") == drug_id:
                is_src = e.get("source") == drug_id
                results.append({
                    "drug_id": e.get("target") if is_src else e.get("source"),
                    "drug_name": e.get("target_name") if is_src else e.get("source_name"),
                    "severity": e.get("severity"),
                    "description": e.get("description", ""),
                })
                if len(results) >= limit:
                    break
        return results

    def graph_subset(self, max_drugs: int = 80, max_edges: int = 500) -> dict:
        """
        Sélectionne les médicaments les plus connectés pour la visualisation.
        Évite de charger les 4267 nœuds dans le navigateur.
        """
        degree: dict[str, int] = {}
        for e in self.edges:
            degree[e["source"]] = degree.get(e["source"], 0) + 1
            degree[e["target"]] = degree.get(e["target"], 0) + 1

        # Médicaments présents dans les arêtes, triés par degré décroissant
        candidates = [d for d in self.drugs if d["drug_id"] in degree]
        candidates.sort(key=lambda d: degree.get(d["drug_id"], 0), reverse=True)
        graph_drugs = candidates[:max_drugs]
        graph_ids = {d["drug_id"] for d in graph_drugs}

        graph_edges = [
            e for e in self.edges
            if e["source"] in graph_ids and e["target"] in graph_ids
        ][:max_edges]

        return {"drugs": graph_drugs, "edges": graph_edges, "degrees": degree}

    # === Prédictions GNN ===
    def get_prediction(self, drug_a: str, drug_b: str) -> Optional[dict]:
        """Retourne la prédiction GNN pour une paire de médicaments."""
        a, b = drug_a.upper(), drug_b.upper()
        for p in self.predictions:
            if (p.get("source_drug_id") == a and p.get("target_drug_id") == b) or \
               (p.get("source_drug_id") == b and p.get("target_drug_id") == a):
                return p
        return None

    def get_drug_predictions(self, drug_id: str, limit: int = 5) -> list[dict]:
        """Retourne les prédictions GNN pour un médicament."""
        drug_id = drug_id.upper()
        preds = [p for p in self.predictions if p.get("source_drug_id") == drug_id]
        preds.sort(key=lambda p: p.get("probability", 0), reverse=True)
        return preds[:limit]

    # === Statistiques ===
    def stats(self) -> dict:
        """Statistiques principales pour le tableau de bord."""
        classes = self.class_distribution()
        return {
            "drugs_count": len(self.all_drugs),
            "interactions_count": len(self.edges),
            "classes_count": len(classes),
            "triples_rdf": 10948,
            "predictions_count": len(self.predictions),
        }

    # === CRUD Médicaments ===
    def add_drug(self, drug_id: str, name: str, drug_class: str) -> tuple[bool, str]:
        """Ajoute un nouveau médicament au graphe."""
        import re
        drug_id = drug_id.upper()
        if not re.match(r"^DB[0-9]{5}$", drug_id):
            return False, "Format invalide (DB + 5 chiffres requis)."
        if self.get_drug(drug_id):
            return False, f"Le médicament {drug_id} existe déjà."
        if len(name) < 2:
            return False, "Nom trop court."
        if len(drug_class) < 2:
            return False, "Classe trop courte."
        new_drug = {"id": len(self.all_drugs), "drug_id": drug_id, "name": name, "class": drug_class}
        self.drugs.append(new_drug)
        self.all_drugs.append(new_drug)
        return True, f"Médicament {drug_id} ({name}) ajouté avec succès."

    def update_drug(self, drug_id: str, name: Optional[str] = None,
                    drug_class: Optional[str] = None) -> tuple[bool, str]:
        """Modifie un médicament existant."""
        drug_id = drug_id.upper()
        for d in self.all_drugs:
            if d.get("drug_id") == drug_id:
                if name:
                    d["name"] = name
                if drug_class:
                    d["class"] = drug_class
                return True, f"Médicament {drug_id} modifié avec succès."
        return False, "Médicament introuvable."

    def delete_drug(self, drug_id: str) -> tuple[bool, str]:
        """Supprime un médicament et ses interactions."""
        drug_id = drug_id.upper()
        for i, d in enumerate(self.all_drugs):
            if d.get("drug_id") == drug_id:
                self.all_drugs.pop(i)
                self.edges = [e for e in self.edges if e["source"] != drug_id and e["target"] != drug_id]
                return True, f"Médicament {drug_id} supprimé."
        return False, "Médicament introuvable."


# Instance globale
_data_service: Optional[DataService] = None


def get_data_service() -> DataService:
    """Retourne l'instance singleton du service de données."""
    global _data_service
    if _data_service is None:
        from config import Config
        _data_service = DataService(Config.DATA_DIR).load()
    return _data_service
