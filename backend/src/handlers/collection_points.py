"""Lambda handler for /collection-points endpoints."""

from typing import Any
import uuid

from common.config import get_collection_points_table_name
from common.db import get_dynamodb_client, get_table, scan_all, utc_now_iso
from common.http import (
    BadRequestError,
    error_response,
    get_http_method,
    get_path_param,
    parse_int_field,
    parse_json_body,
    require_non_empty_str,
    response,
)


def _list_collection_points() -> dict[str, Any]:
    table = get_table(get_collection_points_table_name())
    items = scan_all(table)
    items.sort(key=lambda item: str(item.get("name", "")).lower())
    return response(200, {"items": items})


def _create_collection_point(event: dict[str, Any]) -> dict[str, Any]:
    body = parse_json_body(event)
    name = require_non_empty_str(body, "name")
    location = require_non_empty_str(body, "location")
    point_id = body.get("pointId")
    if point_id is None:
        point_id = str(uuid.uuid4())
    elif not isinstance(point_id, str) or not point_id.strip():
        raise BadRequestError("'pointId' must be a non-empty string if provided.")
    else:
        point_id = point_id.strip()

    blankets = parse_int_field(body.get("blanketsAvailable", 0), "blanketsAvailable", minimum=0)
    jackets = parse_int_field(body.get("jacketsAvailable", 0), "jacketsAvailable", minimum=0)

    item = {
        "pointId": point_id,
        "name": name,
        "location": location,
        "blanketsAvailable": blankets,
        "jacketsAvailable": jackets,
        "updatedAt": utc_now_iso(),
    }

    table = get_table(get_collection_points_table_name())
    client = get_dynamodb_client()
    try:
        table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(pointId)",
        )
    except client.exceptions.ConditionalCheckFailedException:
        return error_response(409, f"Collection point '{point_id}' already exists.", code="ALREADY_EXISTS")

    return response(201, {"collectionPoint": item})


def _update_collection_point(event: dict[str, Any], point_id: str) -> dict[str, Any]:
    body = parse_json_body(event)
    updates: dict[str, Any] = {}

    if "name" in body:
        updates["name"] = require_non_empty_str(body, "name")
    if "location" in body:
        updates["location"] = require_non_empty_str(body, "location")
    if "blanketsAvailable" in body:
        updates["blanketsAvailable"] = parse_int_field(
            body["blanketsAvailable"], "blanketsAvailable", minimum=0
        )
    if "jacketsAvailable" in body:
        updates["jacketsAvailable"] = parse_int_field(
            body["jacketsAvailable"], "jacketsAvailable", minimum=0
        )

    if not updates:
        raise BadRequestError(
            "Provide at least one updatable field: name, location, blanketsAvailable, jacketsAvailable."
        )

    updates["updatedAt"] = utc_now_iso()
    expr_names = {f"#f_{idx}": key for idx, key in enumerate(updates)}
    expr_values = {f":v_{idx}": val for idx, val in enumerate(updates.values())}
    set_clauses = [f"#f_{idx} = :v_{idx}" for idx in range(len(updates))]

    table = get_table(get_collection_points_table_name())
    client = get_dynamodb_client()
    try:
        result = table.update_item(
            Key={"pointId": point_id},
            UpdateExpression="SET " + ", ".join(set_clauses),
            ConditionExpression="attribute_exists(pointId)",
            ExpressionAttributeNames=expr_names,
            ExpressionAttributeValues=expr_values,
            ReturnValues="ALL_NEW",
        )
    except client.exceptions.ConditionalCheckFailedException:
        return error_response(404, f"Collection point '{point_id}' not found.", code="NOT_FOUND")

    return response(200, {"collectionPoint": result["Attributes"]})


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Entrypoint for API Gateway requests targeting /collection-points."""
    method = get_http_method(event)
    if method == "OPTIONS":
        return response(200, {"ok": True})

    try:
        point_id = get_path_param(event, "pointId")
        if method == "GET" and not point_id:
            return _list_collection_points()
        if method == "POST" and not point_id:
            return _create_collection_point(event)
        if method == "PATCH" and point_id:
            return _update_collection_point(event, point_id)
        return error_response(405, f"Method '{method}' not supported for this path.", code="METHOD_NOT_ALLOWED")
    except BadRequestError as exc:
        return error_response(400, str(exc), code="BAD_REQUEST")
