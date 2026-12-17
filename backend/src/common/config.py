"""Environment-driven configuration for Blanket Run backend handlers."""

import os


def get_collection_points_table_name() -> str:
    return os.environ.get("COLLECTION_POINTS_TABLE", "CollectionPoints")


def get_shelters_table_name() -> str:
    return os.environ.get("SHELTERS_TABLE", "Shelters")


def get_pickups_table_name() -> str:
    return os.environ.get("PICKUPS_TABLE", "Pickups")


def get_allowed_origin() -> str:
    return os.environ.get("ALLOWED_ORIGIN", "*")
