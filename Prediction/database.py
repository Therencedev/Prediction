"""
database.py — Instance SQLAlchemy partagée.

Importez `db` depuis ce module pour définir vos modèles et effectuer
des requêtes. L'initialisation avec l'application Flask se fait dans
app.py via db.init_app(app).
"""
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()
