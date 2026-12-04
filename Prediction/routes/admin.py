"""Blueprint d'administration : gestion des médicaments et des utilisateurs."""
from flask import Blueprint, render_template, session, redirect, url_for, request, jsonify

from models.user import User, user_manager
from services.data_service import get_data_service

admin_bp = Blueprint("admin", __name__)


def _current_user():
    data = session.get("user")
    return User.from_dict(data) if data else None


def _require_admin():
    """Redirige si l'utilisateur n'est pas admin."""
    user = _current_user()
    if not user:
        return None, redirect(url_for("auth.login"))
    if not user.is_admin:
        return None, redirect(url_for("dashboard.index"))
    return user, None


# === Gestion des médicaments ===
@admin_bp.route("/admin")
def drugs_view():
    """Page d'administration des médicaments."""
    user, redir = _require_admin()
    if redir:
        return redir
    ds = get_data_service()
    stats = ds.stats()
    metrics = ds.metrics
    shacl = ds.shacl
    return render_template(
        "admin.html",
        user=user,
        stats=stats,
        metrics=metrics,
        shacl=shacl,
        active_view="admin",
    )


@admin_bp.route("/api/admin/drugs")
def list_drugs():
    """API : liste paginée des médicaments (CRUD)."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    search = (request.args.get("q", "") or "").lower().strip()
    page = max(1, int(request.args.get("page", 1)))
    per_page = 50
    ds = get_data_service()
    all_drugs = ds.all_drugs
    if search:
        filtered = [
            d for d in all_drugs
            if search in d.get("name", "").lower()
            or search in d.get("drug_id", "").lower()
            or search in d.get("class", "").lower()
        ]
    else:
        filtered = all_drugs
    total = len(filtered)
    start = (page - 1) * per_page
    end = start + per_page
    page_drugs = filtered[start:end]
    return jsonify({
        "success": True,
        "drugs": page_drugs,
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": (total + per_page - 1) // per_page,
    })


@admin_bp.route("/api/admin/drugs/add", methods=["POST"])
def add_drug():
    """API : ajoute un médicament."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    data = request.get_json() or {}
    ds = get_data_service()
    ok, msg = ds.add_drug(
        drug_id=data.get("drug_id", ""),
        name=data.get("name", ""),
        drug_class=data.get("class", ""),
    )
    return jsonify({"success": ok, "message": msg})


@admin_bp.route("/api/admin/drugs/update", methods=["POST"])
def update_drug():
    """API : modifie un médicament."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    data = request.get_json() or {}
    ds = get_data_service()
    ok, msg = ds.update_drug(
        drug_id=data.get("drug_id", ""),
        name=data.get("name"),
        drug_class=data.get("class"),
    )
    return jsonify({"success": ok, "message": msg})


@admin_bp.route("/api/admin/drugs/delete", methods=["POST"])
def delete_drug():
    """API : supprime un médicament."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    data = request.get_json() or {}
    ds = get_data_service()
    ok, msg = ds.delete_drug(data.get("drug_id", ""))
    return jsonify({"success": ok, "message": msg})


# === Gestion des utilisateurs ===
@admin_bp.route("/users")
def users_view():
    """Page de gestion des utilisateurs."""
    user, redir = _require_admin()
    if redir:
        return redir
    return render_template("users.html", user=user, active_view="users")


@admin_bp.route("/api/users")
def list_users():
    """API : liste des utilisateurs."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    users = [
        {"username": u.username, "name": u.name, "role": u.role}
        for u in user_manager.all()
    ]
    return jsonify({"success": True, "users": users})


@admin_bp.route("/api/users/add", methods=["POST"])
def add_user():
    """API : ajoute un utilisateur."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    data = request.get_json() or {}
    ok, msg = user_manager.add(
        username=data.get("username", ""),
        name=data.get("name", ""),
        password=data.get("password", ""),
        role=data.get("role", "user"),
    )
    return jsonify({"success": ok, "message": msg})


@admin_bp.route("/api/users/update", methods=["POST"])
def update_user():
    """API : modifie un utilisateur."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    data = request.get_json() or {}
    ok, msg = user_manager.update(
        username=data.get("username", ""),
        name=data.get("name"),
        role=data.get("role"),
        password=data.get("password"),
    )
    return jsonify({"success": ok, "message": msg})


@admin_bp.route("/api/users/delete", methods=["POST"])
def delete_user():
    """API : supprime un utilisateur."""
    user, redir = _require_admin()
    if redir:
        return jsonify({"success": False, "error": "Accès refusé."}), 403
    data = request.get_json() or {}
    ok, msg = user_manager.delete(data.get("username", ""))
    return jsonify({"success": ok, "message": msg})
