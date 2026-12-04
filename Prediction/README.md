# DDI-KG — Centre de pharmacovigilance

Application web Python (Flask) pour la **détection intelligente d'interactions médicamenteuses**.
Convertie depuis une application HTML/JavaScript monolithique en une architecture Flask professionnelle et bien organisée.

## Fonctionnalités

- **Authentification** avec rôles (administrateur / pharmacien / chercheur)
- **Tableau de bord** avec statistiques et actions rapides
- **Graphe de connaissances** interactif (cytoscape.js) — 4 267 médicaments, 1 M+ interactions
- **Console SPARQL** pour interroger le graphe RDF/OWL
- **Prédiction d'interactions** par modèle GNN GraphSAGE
- **Administration** : CRUD complet sur les médicaments et les utilisateurs
- **Validation SHACL** et métriques GNN (AUC, comparaison Adamic-Adar)

## Palette de couleurs

L'interface utilise les **4 couleurs** demandées pour les menus et boutons :

| Couleur | Hex | Usage |
|---------|-----|-------|
| 🟢 **Vert**   | `#16a34a` | Tableau de bord, actions principales, succès |
| 🟠 **Orange** | `#ea580c` | Prédiction GNN, modifications, avertissements |
| 🔵 **Bleu**   | `#2563eb` | Graphe, navigation, informations |
| 🟣 **Violet** | `#7c3aed` | SPARQL, utilisateurs, accents |

## Structure du projet

```
ddi_kg_app/
├── app.py                      # Application Flask principale (point d'entrée)
├── run.py                      # Script de lancement
├── config.py                   # Configuration (couleurs, sécurité, etc.)
├── requirements.txt            # Dépendances Python
├── README.md                   # Cette documentation
│
├── data/                       # Données JSON pré-calculées
│   ├── drugs.json              # 500 médicaments (échantillon démo)
│   ├── all_drugs.json          # 4 267 médicaments (graphe complet)
│   ├── edges.json              # 3 000 interactions documentées
│   ├── predictions.json        # 200 prédictions GNN
│   ├── metrics.json            # Métriques du modèle GraphSAGE
│   └── shacl.json              # Rapport de validation SHACL
│
├── models/                     # Modèles de données
│   ├── __init__.py
│   └── user.py                 # Modèle Utilisateur + UserManager (CRUD)
│
├── services/                   # Services métier
│   ├── __init__.py
│   ├── data_service.py         # Chargement et requêtage des données
│   └── sparql_engine.py        # Moteur SPARQL simplifié
│
├── routes/                     # Blueprints Flask (contrôleurs)
│   ├── __init__.py             # Enregistrement des blueprints
│   ├── auth.py                 # /login, /logout
│   ├── dashboard.py            # / (tableau de bord)
│   ├── graph.py                # /graph (visualisation)
│   ├── sparql.py               # /sparql (console)
│   ├── predict.py              # /predict (test d'interaction)
│   ├── admin.py                # /admin, /users (CRUD)
│   └── api.py                  # /api/* (endpoints JSON)
│
├── templates/                  # Templates Jinja2
│   ├── base.html               # Base HTML
│   ├── app_layout.html         # Layout avec topbar
│   ├── login.html              # Page de connexion
│   ├── dashboard.html          # Tableau de bord
│   ├── graph.html              # Graphe
│   ├── sparql.html             # Console SPARQL
│   ├── predict.html            # Prédiction
│   ├── admin.html              # Administration médicaments
│   └── users.html              # Gestion utilisateurs
│
└── static/                     # Fichiers statiques
    ├── css/
    │   └── style.css           # Feuille de style (palette vert/orange/bleu/violet)
    └── js/
        ├── graph.js            # Logique du graphe (cytoscape)
        ├── sparql.js           # Logique SPARQL
        ├── predict.js          # Logique de prédiction
        ├── admin.js            # Logique d'administration
        └── users.js            # Logique de gestion utilisateurs
```

## Installation et lancement

### 1. Prérequis
- Python 3.10 ou supérieur

### 2. Installation des dépendances
```bash
cd ddi_kg_app
pip install -r requirements.txt
```

### 3. Lancement

> ⚠️ **IMPORTANT** : C'est une application **Flask**, pas Streamlit.
> Ne lancez PAS avec `streamlit run app.py` — cela provoque l'erreur
> `ValueError: signal only works in main thread of the main interpreter`.

Lancez directement avec Python :

```bash
python app.py
```

ou

```bash
python run.py
```

### 4. Accès à l'application
Ouvrez votre navigateur sur : **http://127.0.0.1:5000**

## Comptes de démonstration

| Identifiant | Mot de passe | Rôle |
|-------------|--------------|------|
| `admin`     | `admin123`   | Administrateur (accès complet) |
| `user`      | `user123`    | Pharmacien (lecture seule) |
| `chercheur` | `recherche`  | Chercheur (lecture seule) |

## Sources des données

- **OGBL-DDI** (Stanford OGB) — graphe de médicaments et d'interactions
- **DrugBank** (CC BY-NC 4.0 académique) — identifiants DrugBank

## Avertissement

Projet de recherche. **Ne constitue pas un avis médical.**
Ne pas utiliser pour une décision thérapeutique réelle.
