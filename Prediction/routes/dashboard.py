"""Blueprint du tableau de bord."""
from flask import Blueprint, render_template, session, redirect, url_for

from models.user import User
from services.data_service import get_data_service

dashboard_bp = Blueprint("dashboard", __name__)


def _current_user():
    """Récupère l'utilisateur courant depuis la session."""
    data = session.get("user")
    if not data:
        return None
    return User.from_dict(data)


@dashboard_bp.route("/")
def index():
    """Tableau de bord principal."""
    user = _current_user()
    if not user:
        return redirect(url_for("auth.login"))
    ds = get_data_service()
    stats = ds.stats()
    class_distribution = ds.class_distribution()[:6]
    return render_template(
        "dashboard.html",
        user=user,
        stats=stats,
        class_distribution=class_distribution,
        active_view="dashboard",
    )
