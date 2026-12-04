"""Blueprint du graphe de connaissances."""
from flask import Blueprint, render_template, session, redirect, url_for, jsonify

from models.user import User
from services.data_service import get_data_service

graph_bp = Blueprint("graph", __name__)


def _current_user():
    data = session.get("user")
    return User.from_dict(data) if data else None


@graph_bp.route("/graph")
def view():
    """Page du graphe interactif."""
    user = _current_user()
    if not user:
        return redirect(url_for("auth.login"))
    return render_template("graph.html", user=user, active_view="graph")


@graph_bp.route("/api/graph/data")
def api_data():
    """API : renvoie le sous-ensemble du graphe pour la visualisation."""
    ds = get_data_service()
    subset = ds.graph_subset(max_drugs=80, max_edges=500)
    # Construire les éléments pour cytoscape
    from services.data_service import DataService
    classes = ds.unique_classes()
    class_colors = class_color_palette(classes)
    elements = []
    for d in subset["drugs"]:
        elements.append({
            "data": {
                "id": d["drug_id"],
                "label": d["name"],
                "color": class_colors.get(d["class"], "#64748b"),
                "class": d["class"],
            }
        })
    for e in subset["edges"]:
        elements.append({
            "data": {
                "id": f"{e['source']}->{e['target']}",
                "source": e["source"],
                "target": e["target"],
                "color": severity_color(e.get("severity", "")),
            }
        })
    return jsonify({
        "elements": elements,
        "drugs_count": len(subset["drugs"]),
        "edges_count": len(subset["edges"]),
        "total_drugs": len(ds.all_drugs),
        "classes": [{"name": c, "color": class_colors.get(c, "#64748b")} for c in classes if c in {d["class"] for d in subset["drugs"]}],
    })


def class_color_palette(classes: list[str]) -> dict[str, str]:
    """Assigne une couleur à chaque classe pharmacologique."""
    # Palette : vert, orange, bleu, violet + variantes
    palette = [
        "#16a34a", "#ea580c", "#2563eb", "#7c3aed",
        "#65a30d", "#d97706", "#0891b2", "#9333ea",
        "#15803d", "#c2410c", "#1d4ed8", "#6d28d9",
    ]
    return {c: palette[i % len(palette)] for i, c in enumerate(classes)}


def severity_color(s: str) -> str:
    """Couleur selon la sévérité de l'interaction."""
    return {
        "Severe": "#dc2626",
        "Modere": "#ea580c",
        "Faible": "#16a34a",
        "Inconnue": "#94a3b8",
    }.get(s, "#94a3b8")
