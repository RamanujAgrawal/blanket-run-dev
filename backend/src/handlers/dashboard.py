"""Lambda handler for GET /dashboard returning collection points, shelters, and pickups."""

from typing import Any

from common.config import (
    get_collection_points_table_name,
    get_pickups_table_name,
    get_shelters_table_name,
)
from common.db import get_table, scan_all
from common.http import error_response, get_http_method, response
from handlers.shelters import URGENCY_RANK


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Return all collection points, shelters (sorted by urgency), and pickups."""
    method = get_http_method(event)
    if method == "OPTIONS":
        return response(200, {"ok": True})
    if method != "GET":
        return error_response(405, f"Method '{method}' not supported for /dashboard.", code="METHOD_NOT_ALLOWED")

    collection_points = scan_all(get_table(get_collection_points_table_name()))
    collection_points.sort(key=lambda item: str(item.get("name", "")).lower())

    shelters = scan_all(get_table(get_shelters_table_name()))
    shelters.sort(
        key=lambda item: (
            URGENCY_RANK.get(str(item.get("urgency", "")).upper(), 99),
            str(item.get("name", "")).lower(),
        )
    )

    pickups = scan_all(get_table(get_pickups_table_name()))
    pickups.sort(key=lambda item: str(item.get("updatedAt", "")), reverse=True)

    return response(
        200,
        {
            "collectionPoints": collection_points,
            "shelters": shelters,
            "pickups": pickups,
        },
    )
