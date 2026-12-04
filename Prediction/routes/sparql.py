"""Blueprint de la console SPARQL."""
from flask import Blueprint, render_template, session, redirect, url_for, request, jsonify

from models.user import User
from services.sparql_engine import get_sparql_engine, EXAMPLE_QUERIES

sparql_bp = Blueprint("sparql", __name__)


def _current_user():
    data = session.get("user")
    return User.from_dict(data) if data else None


@sparql_bp.route("/sparql")
def view():
    """Page de la console SPARQL."""
    user = _current_user()
    if not user:
        return redirect(url_for("auth.login"))
    return render_template(
        "sparql.html",
        user=user,
        examples=EXAMPLE_QUERIES,
        active_view="sparql",
    )


@sparql_bp.route("/api/sparql/execute", methods=["POST"])
def execute():
    """API : exécute une requête SPARQL."""
    data = request.get_json() or {}
    query = data.get("query", "")
    if not query.strip():
        return jsonify({"success": False, "error": "Requête vide.", "vars": [], "bindings": [], "total": 0, "elapsed_ms": 0})
    engine = get_sparql_engine()
    result = engine.execute(query)
    return jsonify(result)
