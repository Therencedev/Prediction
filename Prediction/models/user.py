"""
Modèle Utilisateur.
Gère l'authentification et les rôles (administrateur / pharmacien).
"""
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class User:
    """Représente un utilisateur de la plateforme DDI-KG."""

    username: str
    name: str
    role: str  # 'admin' ou 'user'
    password: str = ""

    @property
    def is_admin(self) -> bool:
        """True si l'utilisateur est administrateur."""
        return self.role == "admin"

    @property
    def display_role(self) -> str:
        """Libellé du rôle pour affichage."""
        return "Administrateur" if self.is_admin else "Pharmacien"

    @property
    def avatar_color(self) -> str:
        """Couleur d'avatar selon le rôle."""
        return "#ea580c" if self.is_admin else "#16a34a"

    @property
    def initials(self) -> str:
        """Initiales pour l'avatar."""
        return self.username[:2].upper()

    def to_dict(self) -> dict:
        """Sérialise l'utilisateur pour la session (sans mot de passe)."""
        return {
            "username": self.username,
            "name": self.name,
            "role": self.role,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "User":
        """Reconstruit un utilisateur depuis la session."""
        return cls(
            username=data.get("username", ""),
            name=data.get("name", ""),
            role=data.get("role", "user"),
        )


class UserManager:
    """
    Gestionnaire d'utilisateurs en mémoire.
    Permet le CRUD complet : ajouter, modifier, supprimer.
    """

    def __init__(self):
        # Utilisateurs par défaut (mêmes que la version HTML d'origine)
        self._users: list[User] = [
            User(username="admin",      name="Administrateur", role="admin", password="admin123"),
            User(username="user",       name="Pharmacien",     role="user",  password="user123"),
            User(username="chercheur",  name="Chercheur",      role="user",  password="recherche"),
        ]

    def all(self) -> list[User]:
        """Retourne tous les utilisateurs."""
        return list(self._users)

    def authenticate(self, username: str, password: str) -> Optional[User]:
        """Authentifie un utilisateur."""
        for u in self._users:
            if u.username == username and u.password == password:
                return u
        return None

    def get(self, username: str) -> Optional[User]:
        """Retourne un utilisateur par son nom d'utilisateur."""
        for u in self._users:
            if u.username == username:
                return u
        return None

    def add(self, username: str, name: str, password: str, role: str) -> tuple[bool, str]:
        """Ajoute un nouvel utilisateur. Retourne (succès, message)."""
        if not username or not password:
            return False, "Nom d'utilisateur et mot de passe requis."
        if self.get(username):
            return False, f'L\'utilisateur "{username}" existe déjà.'
        self._users.append(User(username=username, name=name or username, role=role, password=password))
        return True, f'Utilisateur "{username}" ajouté avec succès.'

    def update(self, username: str, name: Optional[str] = None,
               role: Optional[str] = None, password: Optional[str] = None) -> tuple[bool, str]:
        """Modifie un utilisateur existant."""
        u = self.get(username)
        if not u:
            return False, "Utilisateur introuvable."
        if name:
            u.name = name
        if role:
            u.role = role
        if password:
            u.password = password
        msg = f'Utilisateur "{username}" modifié avec succès.'
        if password:
            msg += " Mot de passe mis à jour."
        return True, msg

    def delete(self, username: str) -> tuple[bool, str]:
        """Supprime un utilisateur."""
        if username == "admin":
            return False, "Impossible de supprimer l'administrateur principal."
        u = self.get(username)
        if not u:
            return False, "Utilisateur introuvable."
        self._users.remove(u)
        return True, f'Utilisateur "{username}" supprimé.'


# Instance globale partagée
user_manager = UserManager()
