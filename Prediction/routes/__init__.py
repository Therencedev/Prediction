"""Enregistrement de tous les blueprints de l'application."""
from flask import Flask

from routes.auth import auth_bp
from routes.dashboard import dashboard_bp
from routes.graph import graph_bp
from routes.sparql import sparql_bp
from routes.predict import predict_bp
from routes.admin import admin_bp
from routes.api import api_bp


def register_blueprints(app: Flask) -> Flask:
    """Enregistre tous les blueprints sur l'application Flask."""
    app.register_blueprint(auth_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(graph_bp)
    app.register_blueprint(sparql_bp)
    app.register_blueprint(predict_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(api_bp)
    return app
