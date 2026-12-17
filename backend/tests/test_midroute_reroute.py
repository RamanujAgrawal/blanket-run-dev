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
    assert "Suggested reroute: Uptown Refuge still needs 30 blankets." in patch_data["flaggedPickups"][0]["alertMessage"]
    assert patch_data["flaggedPickups"][0]["suggestedTargetShelterId"] == "sh-b"
    assert patch_data["flaggedPickups"][0]["suggestedTargetShelterName"] == "Uptown Refuge"
    assert int(patch_data["flaggedPickups"][0]["surplusQuantity"]) == 4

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


def test_suggested_reroute_prioritizes_highest_urgency_shelter(dynamodb_tables):
    _setup_entities()
    # Add a HIGH urgency shelter needing 6 blankets (higher urgency than Uptown Refuge's MEDIUM/30)
    shelters_handler(
        _event(
            "POST",
            {
                "shelterId": "sh-c",
                "name": "North Shelter",
                "location": "12 North Rd",
                "blanketsNeeded": 6,
                "jacketsNeeded": 0,
                "urgency": "HIGH",
            },
        )
    )
    in_transit_id = _claim_pickup("Devon", "blankets", 10, in_transit=True)

    resp = shelters_handler(
        _event("PATCH", {"blanketsNeeded": 4}, path_params={"shelterId": "sh-a"})
    )
    assert resp["statusCode"] == 200
    flagged = json.loads(resp["body"])["flaggedPickups"]
    assert len(flagged) == 1
    assert flagged[0]["pickupId"] == in_transit_id
    assert "Suggested reroute: North Shelter still needs 6 blankets." in flagged[0]["alertMessage"]


def test_alert_handles_no_other_shelters_needing_item(dynamodb_tables):
    _setup_entities()
    shelters_handler(
        _event("PATCH", {"blanketsNeeded": 0}, path_params={"shelterId": "sh-b"})
    )
    _claim_pickup("Robin", "blankets", 8, in_transit=True)

    resp = shelters_handler(
        _event("PATCH", {"blanketsNeeded": 2}, path_params={"shelterId": "sh-a"})
    )
    assert resp["statusCode"] == 200
    msg = json.loads(resp["body"])["flaggedPickups"][0]["alertMessage"]
    assert "REROUTE WARNING" in msg
    assert "No other shelter currently needs blankets" in msg


def test_split_and_reroute_surplus_creates_second_pickup_atomically(dynamodb_tables):
    from lambda_function import lambda_handler

    _setup_entities()
    in_transit_id = _claim_pickup("Jordan", "jackets", 20, in_transit=True)

    needs_resp = lambda_handler(
        {
            "rawPath": "/shelters/sh-a/needs",
            "requestContext": {"stage": "$default", "http": {"method": "PATCH"}},
            "body": json.dumps({"jacketsNeeded": 15}),
        }
    )
    assert needs_resp["statusCode"] == 200
    flagged = json.loads(needs_resp["body"])["flaggedPickups"][0]
    assert int(flagged["surplusQuantity"]) == 5
    assert flagged["suggestedTargetShelterId"] == "sh-b"

    split_resp = lambda_handler(
        {
            "rawPath": f"/claims/{in_transit_id}/reroute",
            "requestContext": {"stage": "$default", "http": {"method": "POST"}},
            "body": json.dumps({"keepQuantity": 15, "targetShelterId": "sh-b"}),
        }
    )
    assert split_resp["statusCode"] == 200
    assert split_resp["headers"]["Access-Control-Allow-Origin"] == "*"
    split_data = json.loads(split_resp["body"])

    original = split_data["pickup"]
    rerouted = split_data["reroutedPickup"]

    assert int(original["quantity"]) == 15
    assert original["shelterId"] == "sh-a"
    assert original["status"] == "IN_TRANSIT"
    assert original["alertMessage"] == ""
    assert "surplusQuantity" not in original

    assert rerouted["pickupId"] != original["pickupId"]
    assert int(rerouted["quantity"]) == 5
    assert rerouted["shelterId"] == "sh-b"
    assert rerouted["status"] == "IN_TRANSIT"
    assert rerouted["volunteerName"] == "Jordan"
    assert rerouted["itemType"] == "jackets"
    assert rerouted["alertMessage"] == ""
    assert "5" in rerouted["note"]


def test_split_and_reroute_keep_zero_cancels_original_and_moves_all(dynamodb_tables):
    from lambda_function import lambda_handler

    _setup_entities()
    in_transit_id = _claim_pickup("Morgan", "blankets", 10, in_transit=True)

    split_resp = lambda_handler(
        {
            "rawPath": f"/claims/{in_transit_id}/reroute",
            "requestContext": {"stage": "$default", "http": {"method": "POST"}},
            "body": json.dumps({"keepQuantity": 0, "targetShelterId": "sh-b"}),
        }
    )
    assert split_resp["statusCode"] == 200
    split_data = json.loads(split_resp["body"])
    assert split_data["pickup"]["status"] == "CANCELLED"
    assert int(split_data["pickup"]["quantity"]) == 0
    assert split_data["reroutedPickup"]["status"] == "IN_TRANSIT"
    assert int(split_data["reroutedPickup"]["quantity"]) == 10
    assert split_data["reroutedPickup"]["shelterId"] == "sh-b"


def test_split_and_reroute_validates_keep_quantity(dynamodb_tables):
    from lambda_function import lambda_handler

    _setup_entities()
    in_transit_id = _claim_pickup("Alex", "blankets", 10, in_transit=True)

    bad_resp = lambda_handler(
        {
            "rawPath": f"/claims/{in_transit_id}/reroute",
            "requestContext": {"stage": "$default", "http": {"method": "POST"}},
            "body": json.dumps({"keepQuantity": 10, "targetShelterId": "sh-b"}),
        }
    )
    assert bad_resp["statusCode"] == 400
