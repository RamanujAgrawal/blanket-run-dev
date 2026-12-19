"""Public intake Lambda handler for POST /intake/supply and POST /intake/shelter."""

from typing import Any
import uuid

from common.config import get_collection_points_table_name, get_shelters_table_name
from common.db import get_table, utc_now_iso
from common.http import (
    BadRequestError,
    error_response,
    get_http_method,
    parse_int_field,
    parse_json_body,
    require_non_empty_str,
    response,
)

VALID_URGENCIES = {"HIGH", "MEDIUM", "LOW"}


def _optional_str(data: dict[str, Any], field: str) -> str:
    val = data.get(field)
    if val is None:
        return ""
    if not isinstance(val, str):
        raise BadRequestError(f"'{field}' must be a string.")
    return val.strip()


def _submit_supply_intake(event: dict[str, Any]) -> dict[str, Any]:
    body = parse_json_body(event)
    name = require_non_empty_str(body, "name")
    location = require_non_empty_str(body, "location")
    contact_name = require_non_empty_str(body, "contactName")
    contact_phone = require_non_empty_str(body, "contactPhone")
    notes = _optional_str(body, "notes")

    blankets = parse_int_field(body.get("blanketsAvailable", 0), "blanketsAvailable", minimum=0)
    jackets = parse_int_field(body.get("jacketsAvailable", 0), "jacketsAvailable", minimum=0)
    if blankets == 0 and jackets == 0:
        raise BadRequestError("Provide at least 1 blanket or jacket in the supply submission.")

    item: dict[str, Any] = {
        "pointId": f"cp-{uuid.uuid4().hex[:10]}",
        "name": name,
        "location": location,
        "blanketsAvailable": blankets,
        "jacketsAvailable": jackets,
        "contactName": contact_name,
        "contactPhone": contact_phone,
        "source": "PUBLIC_INTAKE",
        "updatedAt": utc_now_iso(),
    }
    if notes:
        item["notes"] = notes

    table = get_table(get_collection_points_table_name())
    table.put_item(Item=item)
    return response(201, {"collectionPoint": item})


def _submit_shelter_intake(event: dict[str, Any]) -> dict[str, Any]:
    body = parse_json_body(event)
    name = require_non_empty_str(body, "name")
    location = require_non_empty_str(body, "location")
    contact_name = require_non_empty_str(body, "contactName")
    contact_phone = require_non_empty_str(body, "contactPhone")
    notes = _optional_str(body, "notes")

    blankets_needed = parse_int_field(body.get("blanketsNeeded", 0), "blanketsNeeded", minimum=0)
    jackets_needed = parse_int_field(body.get("jacketsNeeded", 0), "jacketsNeeded", minimum=0)
    if blankets_needed == 0 and jackets_needed == 0:
        raise BadRequestError("Provide at least 1 blanket or jacket needed in the shelter request.")

    raw_urgency = body.get("urgency", "MEDIUM")
    if not isinstance(raw_urgency, str) or raw_urgency.strip().upper() not in VALID_URGENCIES:
        raise BadRequestError("'urgency' must be one of HIGH, MEDIUM, LOW.")
    urgency = raw_urgency.strip().upper()

    item: dict[str, Any] = {
        "shelterId": f"sh-{uuid.uuid4().hex[:10]}",
        "name": name,
        "location": location,
        "blanketsNeeded": blankets_needed,
        "jacketsNeeded": jackets_needed,
        "urgency": urgency,
        "contactName": contact_name,
        "contactPhone": contact_phone,
        "source": "PUBLIC_INTAKE",
        "updatedAt": utc_now_iso(),
    }
    if notes:
        item["notes"] = notes

    table = get_table(get_shelters_table_name())
    table.put_item(Item=item)
    return response(201, {"shelter": item})


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Entrypoint for public /intake/supply and /intake/shelter endpoints."""
    method = get_http_method(event)
    if method == "OPTIONS":
        return response(200, {"ok": True})
    if method != "POST":
        return error_response(405, f"Method '{method}' not supported for intake.", code="METHOD_NOT_ALLOWED")

    raw_path = (event.get("rawPath") or event.get("path") or "").rstrip("/")
    try:
        if raw_path.endswith("/intake/supply"):
            return _submit_supply_intake(event)
        if raw_path.endswith("/intake/shelter"):
            return _submit_shelter_intake(event)
        return error_response(404, f"Intake route '{raw_path}' not found.", code="NOT_FOUND")
    except BadRequestError as exc:
        return error_response(400, str(exc), code="BAD_REQUEST")
