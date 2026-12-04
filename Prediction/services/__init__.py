"""Services métier de l'application DDI-KG."""
from services.data_service import DataService, get_data_service
from services.sparql_engine import SparqlEngine, get_sparql_engine, EXAMPLE_QUERIES

__all__ = ["DataService", "get_data_service", "SparqlEngine", "get_sparql_engine", "EXAMPLE_QUERIES"]
