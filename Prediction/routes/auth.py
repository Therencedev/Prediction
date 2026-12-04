"""Blueprint d'authentification : login, logout, register."""
from flask import Blueprint, render_template, request, redirect, url_for, session, jsonify, flash

from models.user import user_manager

auth_bp = Blueprint("auth", __name__)


@auth_bp.route("/login", methods=["GET", "POST"])
def login():
    """Page de connexion."""
    if request.method == "POST":
        username = (request.form.get("username", "") or "").strip()
        password = request.form.get("password", "") or ""
        user = user_manager.authenticate(username, password)
        if user:
            session.permanent = True
            session["user"] = user.to_dict()
            return redirect(url_for("dashboard.index"))
        return render_template("login.html", error="Identifiant ou mot de passe incorrect.", username=username)
    return render_template("login.html", error=None, username="")


@auth_bp.route("/register", methods=["GET", "POST"])
def register():
    """Page de création de compte."""
    if request.method == "POST":
        username = (request.form.get("username", "") or "").strip()
        name     = (request.form.get("name", "") or "").strip()
        password = request.form.get("password", "") or ""
        confirm  = request.form.get("confirm", "") or ""

        # Validations côté serveur
        if not username or not name or not password:
            return render_template("register.html",
                                   error="Tous les champs sont obligatoires.",
                                   form=request.form)
        if len(username) < 3:
            return render_template("register.html",
                                   error="L'identifiant doit contenir au moins 3 caractères.",
                                   form=request.form)
        if len(password) < 6:
            return render_template("register.html",
                                   error="Le mot de passe doit contenir au moins 6 caractères.",
                                   form=request.form)
        if password != confirm:
            return render_template("register.html",
                                   error="Les mots de passe ne correspondent pas.",
                                   form=request.form)

        ok, msg = user_manager.add(username=username, name=name,
                                   password=password, role="user")
        if not ok:
            return render_template("register.html", error=msg, form=request.form)

        # Connexion automatique après inscription
        user = user_manager.get(username)
        session.permanent = True
        session["user"] = user.to_dict()
        return redirect(url_for("dashboard.index"))

    return render_template("register.html", error=None, form={})


@auth_bp.route("/logout")
def logout():
    """Déconnexion."""
    session.clear()
    return redirect(url_for("auth.login"))
