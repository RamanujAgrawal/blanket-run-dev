"""Lambda handler for /shelters endpoints, including mid-route need reduction alerts."""

from typing import Any
import uuid

from boto3.dynamodb.conditions import Attr

from common.config import get_pickups_table_name, get_shelters_table_name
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

VALID_URGENCIES = {"HIGH", "MEDIUM", "LOW"}
URGENCY_RANK = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
NEED_FIELDS = (
    ("blankets", "blanketsNeeded"),
    ("jackets", "jacketsNeeded"),
)


def _validate_urgency(value: Any) -> str:
    if not isinstance(value, str) or value.strip().upper() not in VALID_URGENCIES:
        raise BadRequestError("'urgency' must be one of HIGH, MEDIUM, LOW.")
    return value.strip().upper()


def _list_shelters() -> dict[str, Any]:
    table = get_table(get_shelters_table_name())
    items = scan_all(table)
    items.sort(
        key=lambda item: (
            URGENCY_RANK.get(str(item.get("urgency", "")).upper(), 99),
            str(item.get("name", "")).lower(),
        )
    )
    return response(200, {"items": items})


def _create_shelter(event: dict[str, Any]) -> dict[str, Any]:
    body = parse_json_body(event)
    name = require_non_empty_str(body, "name")
    location = require_non_empty_str(body, "location")

    shelter_id = body.get("shelterId")
    if shelter_id is None:
        shelter_id = str(uuid.uuid4())
    elif not isinstance(shelter_id, str) or not shelter_id.strip():
        raise BadRequestError("'shelterId' must be a non-empty string if provided.")
    else:
        shelter_id = shelter_id.strip()

    blankets_needed = parse_int_field(body.get("blanketsNeeded", 0), "blanketsNeeded", minimum=0)
    jackets_needed = parse_int_field(body.get("jacketsNeeded", 0), "jacketsNeeded", minimum=0)
    urgency = _validate_urgency(body.get("urgency", "MEDIUM"))

    item = {
        "shelterId": shelter_id,
        "name": name,
        "location": location,
        "blanketsNeeded": blankets_needed,
        "jacketsNeeded": jackets_needed,
        "urgency": urgency,
        "updatedAt": utc_now_iso(),
    }

    table = get_table(get_shelters_table_name())
    client = get_dynamodb_client()
    try:
        table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(shelterId)",
        )
    except client.exceptions.ConditionalCheckFailedException:
        return error_response(409, f"Shelter '{shelter_id}' already exists.", code="ALREADY_EXISTS")

    return response(201, {"shelter": item})


def _find_suggested_reroute(excluded_shelter_id: str, item_type: str) -> dict[str, Any] | None:
    """Find the highest-priority alternative shelter that still needs `item_type`."""
    needed_field = "blanketsNeeded" if item_type == "blankets" else "jacketsNeeded"
    shelters = scan_all(get_table(get_shelters_table_name()))
    candidates = [
        shelter
        for shelter in shelters
        if shelter.get("shelterId") != excluded_shelter_id
        and int(shelter.get(needed_field, 0)) > 0
    ]
    if not candidates:
        return None

    candidates.sort(
        key=lambda shelter: (
            URGENCY_RANK.get(str(shelter.get("urgency", "")).upper(), 99),
            -int(shelter.get(needed_field, 0)),
            str(shelter.get("name", "")).lower(),
        )
    )
    best = candidates[0]
    return {
        "shelterId": best["shelterId"],
        "name": str(best.get("name", best["shelterId"])),
        "needed": int(best.get(needed_field, 0)),
        "urgency": str(best.get("urgency", "MEDIUM")).upper(),
    }


def _reconcile_in_transit_pickups(
    shelter_id: str,
    shelter_name: str,
    item_type: str,
    old_need: int,
    new_need: int,
    now: str,
) -> list[dict[str, Any]]:
    """Flag IN_TRANSIT pickups whenever total inbound quantity exceeds the shelter's new need."""
    pickups_table = get_table(get_pickups_table_name())
    client = get_dynamodb_client()

    active_pickups = scan_all(
        pickups_table,
        FilterExpression=(
            Attr("shelterId").eq(shelter_id)
            & Attr("itemType").eq(item_type)
            & Attr("status").eq("IN_TRANSIT")
        ),
    )
    if not active_pickups:
        return []

    active_pickups.sort(key=lambda item: str(item.get("updatedAt", "")))
    total_in_transit = sum(int(p.get("quantity", 0)) for p in active_pickups)
    flagged: list[dict[str, Any]] = []

    if total_in_transit > new_need:
        suggestion = _find_suggested_reroute(shelter_id, item_type)
        if suggestion:
            reroute_hint = (
                f"Suggested reroute: {suggestion['name']} still needs "
                f"{suggestion['needed']} {item_type}."
            )
        else:
            reroute_hint = (
                f"No other shelter currently needs {item_type}; "
                "consider cancelling to return stock."
            )

        warning = (
            f"REROUTE WARNING: {shelter_name} updated {item_type} needed to {new_need} "
            f"(from {old_need}), while {total_in_transit} {item_type} are currently in transit. "
            f"{reroute_hint}"
        )
        remaining_need = new_need
        for pickup in active_pickups:
            qty = int(pickup.get("quantity", 0))
            keep_qty = min(qty, remaining_need)
            surplus_qty = qty - keep_qty
            remaining_need = max(0, remaining_need - keep_qty)

            if surplus_qty <= 0:
                if pickup.get("alertMessage") or pickup.get("surplusQuantity") is not None:
                    try:
                        pickups_table.update_item(
                            Key={"pickupId": pickup["pickupId"]},
                            UpdateExpression=(
                                "SET alertMessage = :empty, updatedAt = :now "
                                "REMOVE suggestedTargetShelterId, suggestedTargetShelterName, surplusQuantity"
                            ),
                            ConditionExpression="#status = :in_transit",
                            ExpressionAttributeNames={"#status": "status"},
                            ExpressionAttributeValues={
                                ":empty": "",
                                ":now": now,
                                ":in_transit": "IN_TRANSIT",
                            },
                        )
                    except client.exceptions.ConditionalCheckFailedException:
                        continue
                continue

            expr_values: dict[str, Any] = {
                ":msg": warning,
                ":surplus": surplus_qty,
                ":now": now,
                ":in_transit": "IN_TRANSIT",
            }
            if suggestion:
                expr_values[":sug_id"] = suggestion["shelterId"]
                expr_values[":sug_name"] = suggestion["name"]
                update_expr = (
                    "SET alertMessage = :msg, surplusQuantity = :surplus, "
                    "suggestedTargetShelterId = :sug_id, suggestedTargetShelterName = :sug_name, "
                    "updatedAt = :now"
                )
            else:
                update_expr = (
                    "SET alertMessage = :msg, surplusQuantity = :surplus, updatedAt = :now "
                    "REMOVE suggestedTargetShelterId, suggestedTargetShelterName"
                )

            try:
                updated = pickups_table.update_item(
                    Key={"pickupId": pickup["pickupId"]},
                    UpdateExpression=update_expr,
                    ConditionExpression="#status = :in_transit",
                    ExpressionAttributeNames={"#status": "status"},
                    ExpressionAttributeValues=expr_values,
                    ReturnValues="ALL_NEW",
                )
                flagged.append(updated["Attributes"])
            except client.exceptions.ConditionalCheckFailedException:
                # Pickup left IN_TRANSIT concurrently; skip flagging stale row.
                continue
    elif total_in_transit <= new_need:
        # Clear stale reroute alerts if increased shelter demand now covers in-transit stock.
        for pickup in active_pickups:
            if not pickup.get("alertMessage") and pickup.get("surplusQuantity") is None:
                continue
            try:
                pickups_table.update_item(
                    Key={"pickupId": pickup["pickupId"]},
                    UpdateExpression=(
                        "SET alertMessage = :empty, updatedAt = :now "
                        "REMOVE suggestedTargetShelterId, suggestedTargetShelterName, surplusQuantity"
                    ),
                    ConditionExpression="#status = :in_transit",
                    ExpressionAttributeNames={"#status": "status"},
                    ExpressionAttributeValues={
                        ":empty": "",
                        ":now": now,
                        ":in_transit": "IN_TRANSIT",
                    },
                )
            except client.exceptions.ConditionalCheckFailedException:
                continue

    return flagged


def _update_shelter(event: dict[str, Any], shelter_id: str) -> dict[str, Any]:
    body = parse_json_body(event)
    updates: dict[str, Any] = {}

    if "name" in body:
        updates["name"] = require_non_empty_str(body, "name")
    if "location" in body:
        updates["location"] = require_non_empty_str(body, "location")
    if "blanketsNeeded" in body:
        updates["blanketsNeeded"] = parse_int_field(
            body["blanketsNeeded"], "blanketsNeeded", minimum=0
        )
    if "jacketsNeeded" in body:
        updates["jacketsNeeded"] = parse_int_field(
            body["jacketsNeeded"], "jacketsNeeded", minimum=0
        )
    if "urgency" in body:
        updates["urgency"] = _validate_urgency(body["urgency"])

    if not updates:
        raise BadRequestError(
            "Provide at least one updatable field: name, location, blanketsNeeded, jacketsNeeded, urgency."
        )

    shelters_table = get_table(get_shelters_table_name())
    client = get_dynamodb_client()

    existing_resp = shelters_table.get_item(Key={"shelterId": shelter_id})
    existing = existing_resp.get("Item")
    if not existing:
        return error_response(404, f"Shelter '{shelter_id}' not found.", code="NOT_FOUND")

    now = utc_now_iso()
    updates["updatedAt"] = now

    expr_names = {f"#f_{idx}": key for idx, key in enumerate(updates)}
    expr_values = {f":v_{idx}": val for idx, val in enumerate(updates.values())}
    set_clauses = [f"#f_{idx} = :v_{idx}" for idx in range(len(updates))]

    try:
        result = shelters_table.update_item(
            Key={"shelterId": shelter_id},
            UpdateExpression="SET " + ", ".join(set_clauses),
            ConditionExpression="attribute_exists(shelterId)",
            ExpressionAttributeNames=expr_names,
            ExpressionAttributeValues=expr_values,
            ReturnValues="ALL_NEW",
        )
    except client.exceptions.ConditionalCheckFailedException:
        return error_response(404, f"Shelter '{shelter_id}' not found.", code="NOT_FOUND")

    updated_shelter = result["Attributes"]
    shelter_name = str(updated_shelter.get("name", shelter_id))

    flagged_pickups: list[dict[str, Any]] = []
    for item_type, field_name in NEED_FIELDS:
        if field_name in updates:
            old_need = int(existing.get(field_name, 0))
            new_need = int(updated_shelter.get(field_name, 0))
            flagged_pickups.extend(
                _reconcile_in_transit_pickups(
                    shelter_id=shelter_id,
                    shelter_name=shelter_name,
                    item_type=item_type,
                    old_need=old_need,
                    new_need=new_need,
                    now=now,
                )
            )

    return response(200, {"shelter": updated_shelter, "flaggedPickups": flagged_pickups})


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Entrypoint for API Gateway requests targeting /shelters and /shelters/{id}/needs."""
    method = get_http_method(event)
    if method == "OPTIONS":
        return response(200, {"ok": True})

    try:
        shelter_id = get_path_param(event, "shelterId") or get_path_param(event, "id")
        if method == "GET" and not shelter_id:
            return _list_shelters()
        if method == "POST" and not shelter_id:
            return _create_shelter(event)
        if method == "PATCH" and shelter_id:
            return _update_shelter(event, shelter_id)
        return error_response(405, f"Method '{method}' not supported for this path.", code="METHOD_NOT_ALLOWED")
    except BadRequestError as exc:
        return error_response(400, str(exc), code="BAD_REQUEST")
