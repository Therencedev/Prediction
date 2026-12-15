"""Blueprint de la prédiction d'interactions par GNN."""
import csv
import io
import json as _json
from flask import Blueprint, render_template, session, redirect, url_for, request, jsonify, Response

from models.user import User
from services.data_service import get_data_service

predict_bp = Blueprint("predict", __name__)


def _current_user():
    data = session.get("user")
    return User.from_dict(data) if data else None


@predict_bp.route("/predict")
def view():
    """Page de test d'interaction."""
    user = _current_user()
    if not user:
        return redirect(url_for("auth.login"))
    ds = get_data_service()
    # Suggestions : les 8 médicaments les plus connectés
    degrees: dict[str, int] = {}
    for e in ds.edges:
        degrees[e["source"]] = degrees.get(e["source"], 0) + 1
        degrees[e["target"]] = degrees.get(e["target"], 0) + 1
    sugg = sorted(
        [d for d in ds.drugs if d["drug_id"] in degrees],
        key=lambda d: degrees.get(d["drug_id"], 0),
        reverse=True,
    )[:8]
    return render_template("predict.html", user=user, suggestions=sugg, active_view="predict")


@predict_bp.route("/interactions")
def interactions_view():
    """Page de parcours des 3000 interactions documentées."""
    user = _current_user()
    if not user:
        return redirect(url_for("auth.login"))
    ds = get_data_service()
    # Compter par sévérité pour les filtres
    severity_counts = {}
    for e in ds.edges:
        s = e.get("severity", "Inconnue")
        severity_counts[s] = severity_counts.get(s, 0) + 1
    return render_template(
        "interactions.html",
        user=user,
        total_interactions=len(ds.edges),
        severity_counts=severity_counts,
        active_view="predict",
    )


@predict_bp.route("/api/predict/interaction", methods=["POST"])
def test_interaction():
    """API : teste l'interaction entre deux médicaments."""
    data = request.get_json() or {}
    a = (data.get("drug_a", "") or "").strip().upper()
    b = (data.get("drug_b", "") or "").strip().upper()
    if not a or not b:
        return jsonify({"success": False, "error": "Sélectionnez deux médicaments."})
    if a == b:
        return jsonify({"success": False, "error": "Les deux médicaments doivent être différents."})
    ds = get_data_service()
    drug_a = ds.get_drug(a)
    drug_b = ds.get_drug(b)
    if not drug_a or not drug_b:
        return jsonify({"success": False, "error": "Médicament introuvable dans l'échantillon démo."})
    known = ds.get_interaction(a, b)
    gnn = ds.get_prediction(a, b)
    # Déterminer le verdict
    if known:
        verdict = "confirmed"
        verdict_label = "Interaction confirmée dans le graphe"
        verdict_color = "red"
        verdict_icon = "⚠️"
    elif gnn and gnn.get("probability", 0) >= 0.5:
        verdict = "probable"
        verdict_label = "Interaction probable (prédiction GNN)"
        verdict_color = "orange"
        verdict_icon = "🔍"
    elif gnn and gnn.get("probability", 0) < 0.5:
        verdict = "none"
        verdict_label = "Aucune interaction connue (GNN peu confiant)"
        verdict_color = "green"
        verdict_icon = "✅"
    else:
        verdict = "unknown"
        verdict_label = "Aucune interaction documentée"
        verdict_color = "slate"
        verdict_icon = "❓"
    same_class = (drug_a["class"] == drug_b["class"]) and drug_a["class"] != "Autres"

    # ── Journaliser le test en base de données ───────────────────
    try:
        from models.db_models import InteractionLog
        from database import db
        from models.user import User
        user_session = session.get("user")
        log_username = User.from_dict(user_session).username if user_session else None
        log = InteractionLog(
            username=log_username,
            drug_a_id=a,
            drug_a_name=drug_a.get("name", ""),
            drug_b_id=b,
            drug_b_name=drug_b.get("name", ""),
            verdict=verdict,
            verdict_label=verdict_label,
            gnn_probability=gnn.get("probability") if gnn else None,
            severity=known.get("severity") if known else None,
        )
        db.session.add(log)
        db.session.commit()
    except Exception:
        pass  # Ne jamais bloquer le test à cause du journal

    return jsonify({
        "success": True,
        "drug_a": drug_a,
        "drug_b": drug_b,
        "known_interaction": known,
        "gnn_prediction": gnn,
        "verdict": verdict,
        "verdict_label": verdict_label,
        "verdict_color": verdict_color,
        "verdict_icon": verdict_icon,
        "same_class": same_class,
    })


@predict_bp.route("/api/predict/drug", methods=["POST"])
def predict_drug():
    """API : analyse un médicament unique (interactions + prédictions GNN)."""
    data = request.get_json() or {}
    drug_id = (data.get("drug_id", "") or "").strip().upper()
    if not drug_id:
        return jsonify({"success": False, "error": "Identifiant requis."})
    ds = get_data_service()
    drug = ds.get_drug(drug_id)
    if not drug:
        return jsonify({"success": False, "error": f"Médicament {drug_id} introuvable."})
    known = ds.get_drug_interactions(drug_id, limit=30)
    preds = ds.get_drug_predictions(drug_id, limit=5)
    same_class_count = sum(1 for d in ds.all_drugs if d.get("class") == drug["class"]) - 1
    return jsonify({
        "success": True,
        "drug": drug,
        "known_interactions": known,
        "gnn_predictions": preds,
        "same_class_count": same_class_count,
    })


@predict_bp.route("/api/search/drugs")
def search_drugs():
    """API : recherche de médicaments pour l'autocomplétion."""
    q = request.args.get("q", "")
    ds = get_data_service()
    results = ds.search_drugs(q, limit=8)
    return jsonify({"results": results})


@predict_bp.route("/api/predict/random-pair")
def random_pair():
    """
    API : tire une interaction au hasard parmi les 3000 interactions
    documentées. Garantit que la paire testée a une interaction connue,
    pour que l'utilisateur voie réellement les données du graphe.
    """
    import random
    ds = get_data_service()
    if not ds.edges:
        return jsonify({"success": False, "error": "Aucune interaction disponible."})
    edge = random.choice(ds.edges)
    return jsonify({
        "success": True,
        "drug_a": edge.get("source"),
        "drug_b": edge.get("target"),
        "severity": edge.get("severity"),
        "has_interaction": True,
        "total_interactions": len(ds.edges),
    })


@predict_bp.route("/api/predict/interactions")
def list_interactions():
    """
    API : liste paginée des 3000 interactions documentées.
    Permet de parcourir toutes les interactions du graphe.
    """
    ds = get_data_service()
    page = max(1, int(request.args.get("page", 1)))
    per_page = 50
    severity = request.args.get("severity", "").strip()
    search = request.args.get("q", "").strip().lower()

    edges = ds.edges
    # Filtrer par sévérité
    if severity and severity != "all":
        edges = [e for e in edges if e.get("severity", "") == severity]
    # Filtrer par recherche (nom de médicament)
    if search:
        edges = [
            e for e in edges
            if search in (e.get("source_name", "")).lower()
            or search in (e.get("target_name", "")).lower()
            or search in (e.get("source", "")).lower()
            or search in (e.get("target", "")).lower()
        ]

    total = len(edges)
    start = (page - 1) * per_page
    end = start + per_page
    page_edges = edges[start:end]

    # Compter par sévérité pour les filtres
    severity_counts = {}
    for e in ds.edges:
        s = e.get("severity", "Inconnue")
        severity_counts[s] = severity_counts.get(s, 0) + 1

    return jsonify({
        "success": True,
        "interactions": page_edges,
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": (total + per_page - 1) // per_page,
        "severity_counts": severity_counts,
    })


def _get_filtered_interactions(ds):
    """Applique les mêmes filtres que list_interactions, sans pagination."""
    severity = request.args.get("severity", "").strip()
    search = request.args.get("q", "").strip().lower()
    edges = ds.edges
    if severity and severity != "all":
        edges = [e for e in edges if e.get("severity", "") == severity]
    if search:
        edges = [
            e for e in edges
            if search in (e.get("source_name", "")).lower()
            or search in (e.get("target_name", "")).lower()
            or search in (e.get("source", "")).lower()
            or search in (e.get("target", "")).lower()
        ]
    return edges


@predict_bp.route("/api/predict/interactions/export/csv")
def export_interactions_csv():
    """
    Export CSV de toutes les interactions filtrées (search + severity).
    Respecte les mêmes paramètres que /api/predict/interactions.
    """
    user = _current_user()
    if not user:
        return jsonify({"success": False, "error": "Authentification requise."}), 401

    ds = get_data_service()
    edges = _get_filtered_interactions(ds)

    output = io.StringIO()
    writer = csv.writer(output, delimiter=";", quoting=csv.QUOTE_ALL)
    writer.writerow(["#", "Drug A ID", "Drug A Name", "Drug B ID", "Drug B Name", "Severity", "Description"])
    for i, e in enumerate(edges, start=1):
        writer.writerow([
            i,
            e.get("source", ""),
            e.get("source_name", ""),
            e.get("target", ""),
            e.get("target_name", ""),
            e.get("severity", "Inconnue"),
            e.get("description", ""),
        ])

    csv_bytes = output.getvalue().encode("utf-8-sig")  # BOM pour Excel
    return Response(
        csv_bytes,
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=interactions.csv"},
    )


@predict_bp.route("/api/predict/interactions/export/json")
def export_interactions_json():
    """
    Export JSON de toutes les interactions filtrées (search + severity).
    Respecte les mêmes paramètres que /api/predict/interactions.
    """
    user = _current_user()
    if not user:
        return jsonify({"success": False, "error": "Authentification requise."}), 401

    ds = get_data_service()
    edges = _get_filtered_interactions(ds)

    payload = _json.dumps(
        {"total": len(edges), "interactions": edges},
        ensure_ascii=False,
        indent=2,
    ).encode("utf-8")
    return Response(
        payload,
        mimetype="application/json",
        headers={"Content-Disposition": "attachment; filename=interactions.json"},
    )
