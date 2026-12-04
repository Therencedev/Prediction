#!/usr/bin/env python3
"""
Script de lancement de l'application DDI-KG.
Usage : python run.py
"""
from app import app


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
