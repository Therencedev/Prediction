"""
DDI-KG — Application Flask principale.
Centre de pharmacovigilance pour la détection d'interactions médicamenteuses.

Lancement :
    python app.py
Puis ouvrez http://127.0.0.1:5000

Comptes de démonstration :
    admin / admin123      (administrateur, accès complet)
    user  / user123       (pharmacien, lecture seule)
    chercheur / recherche (pharmacien, lecture seule)
"""
import os

from flask import Flask, redirect, url_for, session
from extensions import db
from werkzeug.middleware.proxy_fix import ProxyFix

from config import CONFIGS
from routes import register_blueprints


def create_app(config_name: str = "default") -> Flask:
    """Fabrique l'application Flask."""
    config = CONFIGS.get(config_name, CONFIGS["default"])
    app = Flask(__name__, template_folder="templates", static_folder="static")
    app.config.from_object(config)
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    # ── Initialiser SQLAlchemy ───────────────────────────────────
    db.init_app(app)

    # Enregistrer les blueprints
    register_blueprints(app)

    with app.app_context():
        # Créer toutes les tables si elles n'existent pas
        from models import db_models  # noqa — enregistre les modèles auprès de SQLAlchemy
        db.create_all()

        # Insérer les comptes par défaut si la base est vide
        from models.user import user_manager
        user_manager.seed()

        # Précharger les données JSON (médicaments, interactions, etc.)
        from services.data_service import get_data_service
        get_data_service()

    # Filtre Jinja : couleur selon la sévérité
    @app.template_filter("severity_color")
    def severity_color(s):
        return {
            "Severe": "#dc2626",
            "Modere": "#ea580c",
            "Faible": "#16a34a",
            "Inconnue": "#94a3b8",
        }.get(s, "#94a3b8")

    @app.template_filter("severity_class")
    def severity_class(s):
        return {
            "Severe": "sev-severe",
            "Modere": "sev-modere",
            "Faible": "sev-faible",
            "Inconnue": "sev-inconnue",
        }.get(s, "sev-inconnue")

    @app.template_filter("translate_interaction")
    def translate_interaction(desc):
        """Traduit les descriptions d'interactions de l'anglais vers le français."""
        if not desc:
            return ""
        import re
        t = desc
        rules = [
            (r"The metabolism of (\w+) can be decreased when combined with (\w+)",
             r"Le métabolisme de \1 peut être diminué lorsqu'il est combiné avec \2"),
            (r"The metabolism of (\w+) can be increased when combined with (\w+)",
             r"Le métabolisme de \1 peut être augmenté lorsqu'il est combiné avec \2"),
            (r"The serum concentration of (\w+) can be increased when it is combined with (\w+)",
             r"La concentration sérique de \1 peut être augmentée lorsqu'elle est combinée avec \2"),
            (r"The serum concentration of (\w+) can be decreased when it is combined with (\w+)",
             r"La concentration sérique de \1 peut être diminuée lorsqu'elle est combinée avec \2"),
            (r"The risk or severity of (\w+) can be increased when (\w+) is combined with (\w+)",
             r"Le risque ou la sévérité de \1 peut être augmenté lorsque \2 est combiné avec \3"),
            (r"(\w+) may decrease the excretion rate of (\w+) which could result in a higher serum level",
             r"\1 peut diminuer le taux d'excrétion de \2, ce qui pourrait entraîner un taux sérique plus élevé"),
            (r"(\w+) may increase the arrhythmogenic activities of (\w+)",
             r"\1 peut augmenter les activités arythmogènes de \2"),
            (r"(\w+) may increase the central nervous system depressant \(CNS depressant\) activities of (\w+)",
             r"\1 peut augmenter les activités dépresseurs du système nerveux central de \2"),
            (r"(\w+) may increase the anticoagulant activities of (\w+)",
             r"\1 peut augmenter les activités anticoagulantes de \2"),
            (r"(\w+) may decrease the anticoagulant activities of (\w+)",
             r"\1 peut diminuer les activités anticoagulantes de \2"),
            (r"The risk or severity of QTc prolongation can be increased when (\w+) is combined with (\w+)",
             r"Le risque ou la sévérité de l'allongement du QTc peut être augmenté lorsque \1 est combiné avec \2"),
            (r"The risk or severity of hypotension can be increased when (\w+) is combined with (\w+)",
             r"Le risque ou la sévérité de l'hypotension peut être augmenté lorsque \1 est combiné avec \2"),
            (r"The risk or severity of hypertension can be increased when (\w+) is combined with (\w+)",
             r"Le risque ou la sévérité de l'hypertension peut être augmenté lorsque \1 est combiné avec \2"),
            (r"The risk or severity of adverse effects can be increased when (\w+) is combined with (\w+)",
             r"Le risque ou la sévérité des effets indésirables peut être augmenté lorsque \1 est combiné avec \2"),
            (r"The risk or severity of serotonin syndrome can be increased when (\w+) is combined with (\w+)",
             r"Le risque ou la sévérité du syndrome sérotoninergique peut être augmenté lorsque \1 est combiné avec \2"),
            (r"The therapeutic efficacy of (\w+) can be increased when used in combination with (\w+)",
             r"L'efficacité thérapeutique de \1 peut être augmentée lorsqu'elle est utilisée en combinaison avec \2"),
            (r"The therapeutic efficacy of (\w+) can be decreased when used in combination with (\w+)",
             r"L'efficacité thérapeutique de \1 peut être diminuée lorsqu'elle est utilisée en combinaison avec \2"),
            (r"(\w+) may increase the excretion rate of (\w+) which could result in a lower serum level and potentially a reduction in efficacy",
             r"\1 peut augmenter le taux d'excrétion de \2, ce qui pourrait entraîner un taux sérique plus faible et potentiellement une réduction de l'efficacité"),
            (r"(\w+) may decrease the excretion rate of (\w+) which could result in a higher serum level",
             r"\1 peut diminuer le taux d'excrétion de \2, ce qui pourrait entraîner un taux sérique plus élevé"),
            (r"(\w+) may increase the (\w+) activities of (\w+)",
             r"\1 peut augmenter les activités \2 de \3"),
            (r"(\w+) may decrease the (\w+) activities of (\w+)",
             r"\1 peut diminuer les activités \2 de \3"),
        ]
        for pattern, repl in rules:
            t = re.sub(pattern, repl, t, flags=re.IGNORECASE)
        return t

    # Injecter le contexte global pour les templates
    @app.context_processor
    def inject_globals():
        from services.data_service import get_data_service
        from models.user import User
        ds = get_data_service()
        user_data = session.get("user")
        current_user = User.from_dict(user_data) if user_data else None
        return {
            "app_name": "DDI-KG",
            "app_subtitle": "Centre de pharmacovigilance",
            "current_user": current_user,
            "stats": ds.stats(),
        }

    # Rediriger la racine vers le tableau de bord
    @app.route("/index.html")
    def index_html():
        return redirect(url_for("dashboard.index"))

    return app


# Application prête à l'emploi
app = create_app(os.environ.get("DDI_KG_ENV", "development"))


def _is_main_thread() -> bool:
    """Vérifie si on est dans le thread principal de l'interpréteur."""
    import threading
    return threading.current_thread() is threading.main_thread()


if __name__ == "__main__":
    # IMPORTANT : c'est une application Flask, PAS Streamlit.
    # Lancez avec :  python app.py
    # N'utilisez PAS : streamlit run app.py
    print("=" * 60)
    print("  DDI-KG — Centre de pharmacovigilance")
    print("  Application Flask démarrée")
    print("=" * 60)
    print("  Ouvrez : http://127.0.0.1:5000")
    print("  Comptes : admin/admin123 · user/user123 · chercheur/recherche")
    print("=" * 60)

    # Détecter si on n'est pas dans le thread principal (par ex. si lancé
    # via streamlit run, un import dans un notebook, etc.) et désactiver
    # le reloader pour éviter l'erreur "signal only works in main thread".
    in_main_thread = _is_main_thread()
    use_reloader = in_main_thread and app.config.get("DEBUG", False)

    if not in_main_thread:
        print("  ⚠️ Lancé hors du thread principal : reloader désactivé.")
        print("  ⚠️ Utilisez 'python app.py' pour un fonctionnement optimal.")

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=app.config.get("DEBUG", False),
        use_reloader=use_reloader,
    )
