"""Tests for mid-route shelter need reductions flagging IN_TRANSIT pickups."""

import json

from handlers.collection_points import lambda_handler as cp_handler
from handlers.pickups import lambda_handler as pickups_handler
from handlers.shelters import lambda_handler as shelters_handler


def _event(method: str, body: dict | None = None, path_params: dict | None = None) -> dict:
    return {
        "httpMethod": method,
        "pathParameters": path_params,
        "body": json.dumps(body) if body is not None else None,
    }


def _setup_entities() -> None:
    cp_handler(
        _event(
            "POST",
            {
                "pointId": "cp-a",
                "name": "West Depot",
                "location": "10 West St",
                "blanketsAvailable": 50,
                "jacketsAvailable": 50,
            },
        )
    )
    shelters_handler(
        _event(
            "POST",
            {
                "shelterId": "sh-a",
                "name": "Harbor Shelter",
                "location": "20 Harbor Rd",
                "blanketsNeeded": 25,
                "jacketsNeeded": 20,
                "urgency": "HIGH",
            },
        )
    )
    shelters_handler(
        _event(
            "POST",
            {
                "shelterId": "sh-b",
                "name": "Uptown Refuge",
                "location": "99 Elm St",
                "blanketsNeeded": 30,
                "jacketsNeeded": 15,
                "urgency": "MEDIUM",
            },
        )
    )


def _claim_pickup(volunteer: str, item_type: str, quantity: int, in_transit: bool) -> str:
    resp = pickups_handler(
        _event(
            "POST",
            {
                "volunteerName": volunteer,
                "pointId": "cp-a",
                "shelterId": "sh-a",
                "itemType": item_type,
                "quantity": quantity,
            },
        )
    )
    assert resp["statusCode"] == 201
    pickup_id = json.loads(resp["body"])["pickup"]["pickupId"]
    if in_transit:
        tr = pickups_handler(
            _event("PATCH", {"status": "IN_TRANSIT"}, path_params={"pickupId": pickup_id})
        )
        assert tr["statusCode"] == 200
    return pickup_id


def test_shelter_need_reduction_flags_in_transit_pickups_only(dynamodb_tables):
    _setup_entities()

    in_transit_id = _claim_pickup("Riley", "blankets", 12, in_transit=True)
    claimed_only_id = _claim_pickup("Taylor", "blankets", 5, in_transit=False)
    jackets_transit_id = _claim_pickup("Morgan", "jackets", 6, in_transit=True)

    # Reduce blanketsNeeded from 25 -> 8 (< 12 in transit), leave jacketsNeeded untouched.
    patch_resp = shelters_handler(
        _event("PATCH", {"blanketsNeeded": 8}, path_params={"shelterId": "sh-a"})
    )
    assert patch_resp["statusCode"] == 200
    patch_data = json.loads(patch_resp["body"])
    assert len(patch_data["flaggedPickups"]) == 1
    assert patch_data["flaggedPickups"][0]["pickupId"] == in_transit_id
    assert "REROUTE WARNING" in patch_data["flaggedPickups"][0]["alertMessage"]

    pickups_table = dynamodb_tables.Table("Pickups")
    assert pickups_table.get_item(Key={"pickupId": claimed_only_id})["Item"]["alertMessage"] == ""
    assert pickups_table.get_item(Key={"pickupId": jackets_transit_id})["Item"]["alertMessage"] == ""


def test_reroute_reassigns_shelter_and_clears_alert_message(dynamodb_tables):
    _setup_entities()
    in_transit_id = _claim_pickup("Casey", "blankets", 10, in_transit=True)

    shelters_handler(
        _event("PATCH", {"blanketsNeeded": 0}, path_params={"shelterId": "sh-a"})
    )
    flagged = dynamodb_tables.Table("Pickups").get_item(Key={"pickupId": in_transit_id})["Item"]
    assert "REROUTE WARNING" in flagged["alertMessage"]

    reroute_resp = pickups_handler(
        _event("PATCH", {"rerouteShelterId": "sh-b"}, path_params={"pickupId": in_transit_id})
    )
    assert reroute_resp["statusCode"] == 200
    updated_pickup = json.loads(reroute_resp["body"])["pickup"]
    assert updated_pickup["shelterId"] == "sh-b"
    assert updated_pickup["status"] == "IN_TRANSIT"
    assert updated_pickup["alertMessage"] == ""
