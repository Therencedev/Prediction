"""
models/user.py — Modèle Utilisateur.

Le dataclass `User` est conservé pour la session Flask (léger, sans ORM).
Le `UserManager` utilise maintenant SQLAlchemy via `UserDB` (models/db_models.py).
Les mots de passe sont stockés sous forme de hash Werkzeug (jamais en clair).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from werkzeug.security import generate_password_hash, check_password_hash


# ─────────────────────────────────────────────────────────────
# Dataclass léger — utilisé dans la session Flask uniquement
# ─────────────────────────────────────────────────────────────
@dataclass
class User:
    """Représente un utilisateur dans la session (sans mot de passe)."""

    username: str
    name: str
    role: str         # 'admin' ou 'user'
    password: str = ""   # vide en session, rempli uniquement lors de l'auth

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"

    @property
    def display_role(self) -> str:
        return "Administrateur" if self.is_admin else "Pharmacien"

    @property
    def avatar_color(self) -> str:
        return "#ea580c" if self.is_admin else "#16a34a"

    @property
    def initials(self) -> str:
        return self.username[:2].upper()

    def to_dict(self) -> dict:
        """Sérialise pour la session Flask (sans mot de passe)."""
        return {"username": self.username, "name": self.name, "role": self.role}

    @classmethod
    def from_dict(cls, data: dict) -> "User":
        """Reconstruit depuis la session."""
        return cls(
            username=data.get("username", ""),
            name=data.get("name", ""),
            role=data.get("role", "user"),
        )


# ─────────────────────────────────────────────────────────────
# UserManager — CRUD utilisateurs via SQLAlchemy
# ─────────────────────────────────────────────────────────────
class UserManager:
    """
    Gestion des utilisateurs en base de données (SQLite via SQLAlchemy).
    Interface identique à l'ancienne version en mémoire, plus :
      - Hachage automatique des mots de passe (Werkzeug PBKDF2-SHA256).
      - Persistance totale entre les redémarrages.
      - Méthode seed() pour insérer les comptes par défaut au premier lancement.
    """

    # Comptes créés automatiquement si la table est vide
    _DEFAULTS = [
        {"username": "admin",     "name": "Administrateur", "role": "admin", "password": "admin123"},
        {"username": "user",      "name": "Pharmacien",     "role": "user",  "password": "user123"},
        {"username": "chercheur", "name": "Chercheur",      "role": "user",  "password": "recherche"},
    ]

    # ── Initialisation ──────────────────────────────────────────
    def seed(self) -> None:
        """
        Insère les comptes par défaut si la table users est vide.
        Doit être appelé dans un contexte d'application Flask (app_context).
        """
        from models.db_models import UserDB, db
        if UserDB.query.count() == 0:
            for d in self._DEFAULTS:
                u = UserDB(
                    username=d["username"],
                    name=d["name"],
                    role=d["role"],
                    password_hash=generate_password_hash(d["password"]),
                )
                db.session.add(u)
            db.session.commit()

    # ── Lecture ─────────────────────────────────────────────────
    def all(self) -> list[User]:
        """Retourne tous les utilisateurs actifs."""
        from models.db_models import UserDB
        rows = UserDB.query.filter_by(is_active=True).order_by(UserDB.id).all()
        return [User(username=r.username, name=r.name, role=r.role) for r in rows]

    def get(self, username: str) -> Optional[User]:
        """Retourne un utilisateur par son identifiant, ou None."""
        from models.db_models import UserDB
        row = UserDB.query.filter_by(username=username, is_active=True).first()
        if row is None:
            return None
        return User(username=row.username, name=row.name, role=row.role)

    def authenticate(self, username: str, password: str) -> Optional[User]:
        """
        Vérifie les identifiants.
        Accepte les hashs Werkzeug (nouveaux comptes) ET les mots de passe
        en clair hérités de l'ancienne version fichier JSON.
        """
        from models.db_models import UserDB
        row = UserDB.query.filter_by(username=username, is_active=True).first()
        if row is None:
            return None
        # Hash Werkzeug (format $pbkdf2-sha256$…)
        if row.password_hash.startswith("pbkdf2:") or row.password_hash.startswith("scrypt:"):
            if not check_password_hash(row.password_hash, password):
                return None
        else:
            # Mot de passe en clair hérité → vérifier et re-hasher à la volée
            if row.password_hash != password:
                return None
            from database import db as _db
            row.password_hash = generate_password_hash(password)
            _db.session.commit()
        return User(username=row.username, name=row.name, role=row.role)

    # ── Création ────────────────────────────────────────────────
    def add(self, username: str, name: str, password: str,
            role: str = "user", added_by: str = "") -> tuple[bool, str]:
        """
        Ajoute un utilisateur.
        Règles :
          - username et password obligatoires
          - username min 3 caractères, unique
          - password min 6 caractères
        """
        from models.db_models import UserDB, db
        username = username.strip()
        name = name.strip() or username
        if not username or not password:
            return False, "Nom d'utilisateur et mot de passe requis."
        if len(username) < 3:
            return False, "L'identifiant doit contenir au moins 3 caractères."
        if len(password) < 6:
            return False, "Le mot de passe doit contenir au moins 6 caractères."
        if UserDB.query.filter_by(username=username).first():
            return False, f'L\'utilisateur "{username}" existe déjà.'
        if role not in ("admin", "user"):
            role = "user"
        new_user = UserDB(
            username=username,
            name=name,
            role=role,
            password_hash=generate_password_hash(password),
        )
        db.session.add(new_user)
        db.session.commit()
        return True, f'Utilisateur "{username}" créé avec succès.'

    # ── Modification ─────────────────────────────────────────────
    def update(self, username: str, name: Optional[str] = None,
               role: Optional[str] = None, password: Optional[str] = None) -> tuple[bool, str]:
        """Modifie un utilisateur existant."""
        from models.db_models import UserDB, db
        row = UserDB.query.filter_by(username=username, is_active=True).first()
        if row is None:
            return False, "Utilisateur introuvable."
        changed = []
        if name and name.strip():
            row.name = name.strip()
            changed.append("nom")
        if role and role in ("admin", "user"):
            row.role = role
            changed.append("rôle")
        if password and len(password) >= 6:
            row.password_hash = generate_password_hash(password)
            changed.append("mot de passe")
        elif password and len(password) < 6:
            return False, "Le nouveau mot de passe doit contenir au moins 6 caractères."
        db.session.commit()
        detail = ", ".join(changed) if changed else "aucun changement"
        return True, f'Utilisateur "{username}" modifié ({detail}).'

    # ── Suppression ──────────────────────────────────────────────
    def delete(self, username: str) -> tuple[bool, str]:
        """
        Désactive un utilisateur (soft delete).
        L'administrateur principal ne peut pas être supprimé.
        """
        from models.db_models import UserDB, db
        if username == "admin":
            return False, "Impossible de supprimer l'administrateur principal."
        row = UserDB.query.filter_by(username=username, is_active=True).first()
        if row is None:
            return False, "Utilisateur introuvable."
        row.is_active = False
        db.session.commit()
        return True, f'Utilisateur "{username}" supprimé.'


# Instance globale partagée (accès depuis les blueprints)
user_manager = UserManager()
