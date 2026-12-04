"""
Configuration du module DDI-KG.
Définit les paramètres globaux de l'application Flask.
"""
import os

BASE_DIR = os.path.abspath(os.path.dirname(__file__))


class Config:
    """Configuration principale de l'application."""

    # Sécurité
    SECRET_KEY = os.environ.get("DDI_KG_SECRET_KEY", "ddi-kg-recherche-pharmacovigilance-2024")

    # Dossiers
    DATA_DIR = os.path.join(BASE_DIR, "data")
    STATIC_DIR = os.path.join(BASE_DIR, "static")
    TEMPLATE_DIR = os.path.join(BASE_DIR, "templates")

    # Session
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    PERMANENT_SESSION_LIFETIME = 3600  # 1 heure

    # Palette de couleurs appliquée aux menus et boutons
    COLORS = {
        "vert":   "#16a34a",  # vert principal
        "vert_fonce": "#15803d",
        "orange": "#ea580c",  # orange
        "orange_fonce": "#c2410c",
        "bleu":   "#2563eb",  # bleu
        "bleu_fonce": "#1d4ed8",
        "violet": "#7c3aed",  # violet
        "violet_fonce": "#6d28d9",
    }


class DevelopmentConfig(Config):
    DEBUG = True


class ProductionConfig(Config):
    DEBUG = False


# Dictionnaire des configurations disponibles
CONFIGS = {
    "development": DevelopmentConfig,
    "production": ProductionConfig,
    "default": DevelopmentConfig,
}
