"""Lambda handler for /pickups endpoints with atomic DynamoDB transactions."""

from functools import reduce
import operator
from typing import Any
import uuid

from boto3.dynamodb.conditions import Attr

from common.config import (
    get_collection_points_table_name,
    get_pickups_table_name,
    get_shelters_table_name,
)
from common.db import (
    get_dynamodb_client,
    get_table,
    scan_all,
    serialize_map,
    utc_now_iso,
)
from common.http import (
    BadRequestError,
    error_response,
    get_http_method,
    get_path_param,
    get_query_params,
    parse_int_field,
    parse_json_body,
    require_non_empty_str,
    response,
)

ITEM_TYPE_ATTRS = {
    "blankets": ("blanketsAvailable", "blanketsNeeded"),
    "jackets": ("jacketsAvailable", "jacketsNeeded"),
}
VALID_STATUSES = {"CLAIMED", "IN_TRANSIT", "DELIVERED", "CANCELLED"}
ALLOWED_TRANSITIONS = {
    "CLAIMED": {"IN_TRANSIT", "CANCELLED"},
    "IN_TRANSIT": {"DELIVERED", "CANCELLED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
}


def _validate_item_type(value: Any) -> str:
    if not isinstance(value, str) or value.strip().lower() not in ITEM_TYPE_ATTRS:
        raise BadRequestError("'itemType' must be 'blankets' or 'jackets'.")
    return value.strip().lower()


def _list_pickups(event: dict[str, Any]) -> dict[str, Any]:
    params = get_query_params(event)
    conditions = []

    if "status" in params and params["status"].strip():
        status = params["status"].strip().upper()
        if status not in VALID_STATUSES:
            raise BadRequestError(f"Invalid status filter '{status}'.")
        conditions.append(Attr("status").eq(status))
    if "shelterId" in params and params["shelterId"].strip():
        conditions.append(Attr("shelterId").eq(params["shelterId"].strip()))
    if "pointId" in params and params["pointId"].strip():
        conditions.append(Attr("pointId").eq(params["pointId"].strip()))

    scan_kwargs: dict[str, Any] = {}
    if conditions:
        scan_kwargs["FilterExpression"] = reduce(operator.and_, conditions)

    pickups_table = get_table(get_pickups_table_name())
    items = scan_all(pickups_table, **scan_kwargs)

    volunteer_filter = params.get("volunteerName", "").strip().lower()
    if volunteer_filter:
        items = [
            item
            for item in items
            if volunteer_filter in str(item.get("volunteerName", "")).lower()
        ]

    items.sort(key=lambda item: str(item.get("updatedAt", "")), reverse=True)
    return response(200, {"items": items})


def _create_pickup(event: dict[str, Any]) -> dict[str, Any]:
    body = parse_json_body(event)
    volunteer_name = require_non_empty_str(body, "volunteerName")
    point_id = require_non_empty_str(body, "pointId")
    shelter_id = require_non_empty_str(body, "shelterId")
    item_type = _validate_item_type(body.get("itemType"))
    quantity = parse_int_field(body.get("quantity"), "quantity", minimum=1)

    avail_attr, _ = ITEM_TYPE_ATTRS[item_type]
    points_table_name = get_collection_points_table_name()
    shelters_table_name = get_shelters_table_name()
    pickups_table_name = get_pickups_table_name()

    # Pre-check referenced entities so missing IDs yield a clear 404 before transactional claim.
    point = get_table(points_table_name).get_item(Key={"pointId": point_id}).get("Item")
    if not point:
        return error_response(404, f"Collection point '{point_id}' not found.", code="NOT_FOUND")

    shelter = get_table(shelters_table_name).get_item(Key={"shelterId": shelter_id}).get("Item")
    if not shelter:
        return error_response(404, f"Shelter '{shelter_id}' not found.", code="NOT_FOUND")

    now = utc_now_iso()
    pickup_item = {
        "pickupId": str(uuid.uuid4()),
        "volunteerName": volunteer_name,
        "pointId": point_id,
        "shelterId": shelter_id,
        "itemType": item_type,
        "quantity": quantity,
        "status": "CLAIMED",
        "alertMessage": "",
        "updatedAt": now,
    }

    client = get_dynamodb_client()
    try:
        client.transact_write_items(
            TransactItems=[
                {
                    "Update": {
                        "TableName": points_table_name,
                        "Key": serialize_map({"pointId": point_id}),
                        "ConditionExpression": "attribute_exists(pointId) AND #avail >= :qty",
                        "UpdateExpression": "SET #avail = #avail - :qty, updatedAt = :now",
                        "ExpressionAttributeNames": {"#avail": avail_attr},
                        "ExpressionAttributeValues": serialize_map({":qty": quantity, ":now": now}),
                    }
                },
                {
                    "ConditionCheck": {
                        "TableName": shelters_table_name,
                        "Key": serialize_map({"shelterId": shelter_id}),
                        "ConditionExpression": "attribute_exists(shelterId)",
                    }
                },
                {
                    "Put": {
                        "TableName": pickups_table_name,
                        "Item": serialize_map(pickup_item),
                        "ConditionExpression": "attribute_not_exists(pickupId)",
                    }
                },
            ]
        )
    except client.exceptions.ConditionalCheckFailedException:
        return error_response(
            409,
            f"Insufficient {item_type} available at collection point '{point.get('name', point_id)}'.",
            code="INSUFFICIENT_INVENTORY",
        )
    except client.exceptions.TransactionCanceledException as exc:
        reasons = exc.response.get("CancellationReasons") or []
        if reasons and reasons[0].get("Code") == "ConditionalCheckFailed":
            return error_response(
                409,
                f"Insufficient {item_type} available at collection point '{point.get('name', point_id)}'.",
                code="INSUFFICIENT_INVENTORY",
            )
        return error_response(
            409,
            "Pickup claim conflicted with a concurrent update. Please refresh and try again.",
            code="CLAIM_CONFLICT",
        )

    return response(201, {"pickup": pickup_item})


def _reroute_pickup(pickup: dict[str, Any], new_shelter_id: str) -> dict[str, Any]:
    if pickup.get("status") != "IN_TRANSIT":
        return error_response(
            409,
            "Only IN_TRANSIT pickups can be rerouted.",
            code="INVALID_STATUS_TRANSITION",
        )
    if new_shelter_id == pickup.get("shelterId"):
        raise BadRequestError("'rerouteShelterId' must differ from the current shelterId.")

    shelters_table_name = get_shelters_table_name()
    pickups_table_name = get_pickups_table_name()
    shelter = get_table(shelters_table_name).get_item(Key={"shelterId": new_shelter_id}).get("Item")
    if not shelter:
        return error_response(404, f"Target shelter '{new_shelter_id}' not found.", code="NOT_FOUND")

    now = utc_now_iso()
    pickup_id = pickup["pickupId"]
    client = get_dynamodb_client()
    try:
        client.transact_write_items(
            TransactItems=[
                {
                    "ConditionCheck": {
                        "TableName": shelters_table_name,
                        "Key": serialize_map({"shelterId": new_shelter_id}),
                        "ConditionExpression": "attribute_exists(shelterId)",
                    }
                },
                {
                    "Update": {
                        "TableName": pickups_table_name,
                        "Key": serialize_map({"pickupId": pickup_id}),
                        "ConditionExpression": "#status = :in_transit",
                        "UpdateExpression": (
                            "SET shelterId = :new_sid, alertMessage = :empty, updatedAt = :now "
                            "REMOVE suggestedTargetShelterId, suggestedTargetShelterName, surplusQuantity"
                        ),
                        "ExpressionAttributeNames": {"#status": "status"},
                        "ExpressionAttributeValues": serialize_map(
                            {
                                ":in_transit": "IN_TRANSIT",
                                ":new_sid": new_shelter_id,
                                ":empty": "",
                                ":now": now,
                            }
                        ),
                    }
                },
            ]
        )
    except client.exceptions.TransactionCanceledException:
        return error_response(
            409,
            "Could not reroute pickup due to a concurrent state change.",
            code="REROUTE_CONFLICT",
        )

    updated = get_table(pickups_table_name).get_item(Key={"pickupId": pickup_id}).get("Item")
    return response(200, {"pickup": updated})


def _transition_to_in_transit(pickup: dict[str, Any]) -> dict[str, Any]:
    pickups_table = get_table(get_pickups_table_name())
    client = get_dynamodb_client()
    now = utc_now_iso()
    try:
        result = pickups_table.update_item(
            Key={"pickupId": pickup["pickupId"]},
            UpdateExpression="SET #status = :in_transit, updatedAt = :now",
            ConditionExpression="#status = :claimed",
            ExpressionAttributeNames={"#status": "status"},
            ExpressionAttributeValues={
                ":in_transit": "IN_TRANSIT",
                ":claimed": "CLAIMED",
                ":now": now,
            },
            ReturnValues="ALL_NEW",
        )
    except client.exceptions.ConditionalCheckFailedException:
        return error_response(
            409,
            "Pickup status changed concurrently; refresh and try again.",
            code="STATUS_CONFLICT",
        )
    return response(200, {"pickup": result["Attributes"]})


def _cancel_pickup(pickup: dict[str, Any]) -> dict[str, Any]:
    item_type = pickup["itemType"]
    avail_attr, _ = ITEM_TYPE_ATTRS[item_type]
    quantity = int(pickup["quantity"])
    pickup_id = pickup["pickupId"]
    point_id = pickup["pointId"]
    now = utc_now_iso()

    pickups_table_name = get_pickups_table_name()
    points_table_name = get_collection_points_table_name()
    client = get_dynamodb_client()

    try:
        client.transact_write_items(
            TransactItems=[
                {
                    "Update": {
                        "TableName": pickups_table_name,
                        "Key": serialize_map({"pickupId": pickup_id}),
                        "ConditionExpression": "#status IN (:claimed, :in_transit)",
                        "UpdateExpression": (
                            "SET #status = :cancelled, alertMessage = :empty, updatedAt = :now "
                            "REMOVE suggestedTargetShelterId, suggestedTargetShelterName, surplusQuantity"
                        ),
                        "ExpressionAttributeNames": {"#status": "status"},
                        "ExpressionAttributeValues": serialize_map(
                            {
                                ":claimed": "CLAIMED",
                                ":in_transit": "IN_TRANSIT",
                                ":cancelled": "CANCELLED",
                                ":empty": "",
                                ":now": now,
                            }
                        ),
                    }
                },
                {
                    "Update": {
                        "TableName": points_table_name,
                        "Key": serialize_map({"pointId": point_id}),
                        "ConditionExpression": "attribute_exists(pointId)",
                        "UpdateExpression": "SET #avail = #avail + :qty, updatedAt = :now",
                        "ExpressionAttributeNames": {"#avail": avail_attr},
                        "ExpressionAttributeValues": serialize_map({":qty": quantity, ":now": now}),
                    }
                },
            ]
        )
    except client.exceptions.TransactionCanceledException:
        return error_response(
            409,
            "Pickup cannot be cancelled because its status changed concurrently.",
            code="CANCEL_CONFLICT",
        )

    updated = get_table(pickups_table_name).get_item(Key={"pickupId": pickup_id}).get("Item")
    return response(200, {"pickup": updated})


def _deliver_pickup(pickup: dict[str, Any]) -> dict[str, Any]:
    item_type = pickup["itemType"]
    _, needed_attr = ITEM_TYPE_ATTRS[item_type]
    quantity = int(pickup["quantity"])
    pickup_id = pickup["pickupId"]
    shelter_id = pickup["shelterId"]

    pickups_table_name = get_pickups_table_name()
    shelters_table_name = get_shelters_table_name()
    shelters_table = get_table(shelters_table_name)
    client = get_dynamodb_client()

    for _ in range(3):
        shelter = shelters_table.get_item(Key={"shelterId": shelter_id}).get("Item")
        if not shelter:
            return error_response(404, f"Shelter '{shelter_id}' not found.", code="NOT_FOUND")

        current_needed = int(shelter.get(needed_attr, 0))
        new_needed = max(0, current_needed - quantity)
        now = utc_now_iso()

        try:
            client.transact_write_items(
                TransactItems=[
                    {
                        "Update": {
                            "TableName": pickups_table_name,
                            "Key": serialize_map({"pickupId": pickup_id}),
                            "ConditionExpression": "#status = :in_transit",
                            "UpdateExpression": (
                                "SET #status = :delivered, alertMessage = :empty, updatedAt = :now "
                                "REMOVE suggestedTargetShelterId, suggestedTargetShelterName, surplusQuantity"
                            ),
                            "ExpressionAttributeNames": {"#status": "status"},
                            "ExpressionAttributeValues": serialize_map(
                                {
                                    ":in_transit": "IN_TRANSIT",
                                    ":delivered": "DELIVERED",
                                    ":empty": "",
                                    ":now": now,
                                }
                            ),
                        }
                    },
                    {
                        "Update": {
                            "TableName": shelters_table_name,
                            "Key": serialize_map({"shelterId": shelter_id}),
                            "ConditionExpression": "attribute_exists(shelterId) AND #needed = :expected_needed",
                            "UpdateExpression": "SET #needed = :new_needed, updatedAt = :now",
                            "ExpressionAttributeNames": {"#needed": needed_attr},
                            "ExpressionAttributeValues": serialize_map(
                                {
                                    ":expected_needed": current_needed,
                                    ":new_needed": new_needed,
                                    ":now": now,
                                }
                            ),
                        }
                    },
                ]
            )
            updated = get_table(pickups_table_name).get_item(Key={"pickupId": pickup_id}).get("Item")
            return response(200, {"pickup": updated})
        except client.exceptions.TransactionCanceledException as exc:
            reasons = exc.response.get("CancellationReasons") or []
            if reasons and reasons[0].get("Code") == "ConditionalCheckFailed":
                return error_response(
                    409,
                    "Pickup status changed concurrently; refresh and try again.",
                    code="STATUS_CONFLICT",
                )
            # Retry if the shelter's needed count changed mid-transaction.
            continue

    return error_response(
        409,
        "Delivery conflicted with concurrent shelter updates. Please retry.",
        code="DELIVERY_CONFLICT",
    )


def _update_pickup(event: dict[str, Any], pickup_id: str) -> dict[str, Any]:
    body = parse_json_body(event)
    pickups_table = get_table(get_pickups_table_name())
    pickup = pickups_table.get_item(Key={"pickupId": pickup_id}).get("Item")
    if not pickup:
        return error_response(404, f"Pickup '{pickup_id}' not found.", code="NOT_FOUND")

    has_reroute = "rerouteShelterId" in body and body["rerouteShelterId"] is not None
    has_status = "status" in body and body["status"] is not None

    if not has_reroute and not has_status:
        raise BadRequestError("Provide 'status' or 'rerouteShelterId'.")
    if has_reroute and has_status:
        raise BadRequestError("Provide either 'status' or 'rerouteShelterId', not both.")

    if has_reroute:
        new_shelter_id = require_non_empty_str(body, "rerouteShelterId")
        return _reroute_pickup(pickup, new_shelter_id)

    raw_status = require_non_empty_str(body, "status").upper()
    if raw_status not in VALID_STATUSES:
        raise BadRequestError(f"'status' must be one of {sorted(VALID_STATUSES)}.")

    current_status = pickup.get("status")
    if raw_status not in ALLOWED_TRANSITIONS.get(current_status, set()):
        return error_response(
            409,
            f"Cannot transition pickup from '{current_status}' to '{raw_status}'.",
            code="INVALID_STATUS_TRANSITION",
        )

    if raw_status == "IN_TRANSIT":
        return _transition_to_in_transit(pickup)
    if raw_status == "CANCELLED":
        return _cancel_pickup(pickup)
    if raw_status == "DELIVERED":
        return _deliver_pickup(pickup)

    raise BadRequestError(f"Unsupported status transition '{raw_status}'.")


def _split_and_reroute_pickup(event: dict[str, Any], pickup_id: str) -> dict[str, Any]:
    """Atomically split an IN_TRANSIT pickup, keeping keepQuantity and rerouting surplus."""
    body = parse_json_body(event)
    if "keepQuantity" not in body:
        raise BadRequestError("'keepQuantity' is required.")
    keep_quantity = parse_int_field(body["keepQuantity"], "keepQuantity", minimum=0)
    target_shelter_id = require_non_empty_str(body, "targetShelterId")

    pickups_table_name = get_pickups_table_name()
    shelters_table_name = get_shelters_table_name()
    pickups_table = get_table(pickups_table_name)

    pickup = pickups_table.get_item(Key={"pickupId": pickup_id}).get("Item")
    if not pickup:
        return error_response(404, f"Pickup '{pickup_id}' not found.", code="NOT_FOUND")
    if pickup.get("status") != "IN_TRANSIT":
        return error_response(
            409,
            "Only IN_TRANSIT pickups can be split and rerouted.",
            code="INVALID_STATUS_TRANSITION",
        )

    current_qty = int(pickup.get("quantity", 0))
    if keep_quantity >= current_qty:
        raise BadRequestError(
            f"'keepQuantity' ({keep_quantity}) must be less than current quantity ({current_qty})."
        )
    if target_shelter_id == pickup.get("shelterId"):
        raise BadRequestError("'targetShelterId' must differ from the current shelterId.")

    target_shelter = get_table(shelters_table_name).get_item(
        Key={"shelterId": target_shelter_id}
    ).get("Item")
    if not target_shelter:
        return error_response(
            404, f"Target shelter '{target_shelter_id}' not found.", code="NOT_FOUND"
        )

    surplus = current_qty - keep_quantity
    now = utc_now_iso()
    new_pickup = {
        "pickupId": str(uuid.uuid4()),
        "volunteerName": pickup["volunteerName"],
        "pointId": pickup["pointId"],
        "shelterId": target_shelter_id,
        "itemType": pickup["itemType"],
        "quantity": surplus,
        "status": "IN_TRANSIT",
        "alertMessage": "",
        "note": f"Rerouted surplus of {surplus}",
        "updatedAt": now,
    }

    if keep_quantity == 0:
        orig_update_expr = (
            "SET #status = :cancelled, quantity = :keep_qty, alertMessage = :empty, "
            "note = :orig_note, updatedAt = :now "
            "REMOVE suggestedTargetShelterId, suggestedTargetShelterName, surplusQuantity"
        )
        orig_expr_values: dict[str, Any] = {
            ":in_transit": "IN_TRANSIT",
            ":expected_qty": current_qty,
            ":cancelled": "CANCELLED",
            ":keep_qty": 0,
            ":empty": "",
            ":orig_note": f"Surplus of {surplus} rerouted to {target_shelter.get('name', target_shelter_id)}",
            ":now": now,
        }
    else:
        orig_update_expr = (
            "SET quantity = :keep_qty, alertMessage = :empty, updatedAt = :now "
            "REMOVE suggestedTargetShelterId, suggestedTargetShelterName, surplusQuantity"
        )
        orig_expr_values = {
            ":in_transit": "IN_TRANSIT",
            ":expected_qty": current_qty,
            ":keep_qty": keep_quantity,
            ":empty": "",
            ":now": now,
        }

    client = get_dynamodb_client()
    try:
        client.transact_write_items(
            TransactItems=[
                {
                    "ConditionCheck": {
                        "TableName": shelters_table_name,
                        "Key": serialize_map({"shelterId": target_shelter_id}),
                        "ConditionExpression": "attribute_exists(shelterId)",
                    }
                },
                {
                    "Update": {
                        "TableName": pickups_table_name,
                        "Key": serialize_map({"pickupId": pickup_id}),
                        "ConditionExpression": "#status = :in_transit AND quantity = :expected_qty",
                        "UpdateExpression": orig_update_expr,
                        "ExpressionAttributeNames": {"#status": "status"},
                        "ExpressionAttributeValues": serialize_map(orig_expr_values),
                    }
                },
                {
                    "Put": {
                        "TableName": pickups_table_name,
                        "Item": serialize_map(new_pickup),
                        "ConditionExpression": "attribute_not_exists(pickupId)",
                    }
                },
            ]
        )
    except client.exceptions.TransactionCanceledException:
        return error_response(
            409,
            "Could not split and reroute pickup due to a concurrent update.",
            code="REROUTE_CONFLICT",
        )

    updated_original = pickups_table.get_item(Key={"pickupId": pickup_id}).get("Item")
    return response(200, {"pickup": updated_original, "reroutedPickup": new_pickup})


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Entrypoint for API Gateway requests targeting /pickups and /claims."""
    method = get_http_method(event)
    if method == "OPTIONS":
        return response(200, {"ok": True})

    try:
        pickup_id = get_path_param(event, "pickupId") or get_path_param(event, "id")
        raw_path = (event.get("rawPath") or event.get("path") or "").rstrip("/")
        if method == "GET" and not pickup_id:
            return _list_pickups(event)
        if method == "POST" and pickup_id and raw_path.endswith("/reroute"):
            return _split_and_reroute_pickup(event, pickup_id)
        if method == "POST" and not pickup_id:
            return _create_pickup(event)
        if method == "PATCH" and pickup_id:
            return _update_pickup(event, pickup_id)
        return error_response(405, f"Method '{method}' not supported for this path.", code="METHOD_NOT_ALLOWED")
    except BadRequestError as exc:
        return error_response(400, str(exc), code="BAD_REQUEST")
