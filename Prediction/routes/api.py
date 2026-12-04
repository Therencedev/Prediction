"""Blueprint API général : statistiques, recherche globale."""
from flask import Blueprint, jsonify, session

from models.user import User
from services.data_service import get_data_service

api_bp = Blueprint("api", __name__)


@api_bp.route("/api/stats")
def stats():
    """Statistiques globales du tableau de bord."""
    ds = get_data_service()
    return jsonify(ds.stats())


@api_bp.route("/api/classes")
def classes():
    """Répartition par classe pharmacologique."""
    ds = get_data_service()
    return jsonify({"classes": ds.class_distribution()})
