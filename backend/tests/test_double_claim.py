"""Tests for atomic claim transactions, 409 conflicts, cancellations, and deliveries."""

from concurrent.futures import ThreadPoolExecutor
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


def _seed_pair(blankets_available: int = 10, jackets_available: int = 8) -> tuple[str, str]:
    cp_resp = cp_handler(
        _event(
            "POST",
            {
                "pointId": "cp-1",
                "name": "Central Hub",
                "location": "100 Main St",
                "blanketsAvailable": blankets_available,
                "jacketsAvailable": jackets_available,
            },
        )
    )
    assert cp_resp["statusCode"] == 201

    sh_resp = shelters_handler(
        _event(
            "POST",
            {
                "shelterId": "sh-1",
                "name": "North Shelter",
                "location": "500 Oak Ave",
                "blanketsNeeded": 15,
                "jacketsNeeded": 10,
                "urgency": "HIGH",
            },
        )
    )
    assert sh_resp["statusCode"] == 201
    return "cp-1", "sh-1"


def test_overclaim_returns_409_and_preserves_inventory(dynamodb_tables):
    point_id, shelter_id = _seed_pair(blankets_available=5)

    resp = pickups_handler(
        _event(
            "POST",
            {
                "volunteerName": "Alex",
                "pointId": point_id,
                "shelterId": shelter_id,
                "itemType": "blankets",
                "quantity": 6,
            },
        )
    )
    assert resp["statusCode"] == 409
    payload = json.loads(resp["body"])
    assert payload["code"] == "INSUFFICIENT_INVENTORY"

    cp_item = dynamodb_tables.Table("CollectionPoints").get_item(Key={"pointId": point_id})["Item"]
    assert int(cp_item["blanketsAvailable"]) == 5
    assert dynamodb_tables.Table("Pickups").scan()["Items"] == []


def test_double_claim_prevents_negative_stock_and_returns_409(dynamodb_tables):
    point_id, shelter_id = _seed_pair(blankets_available=10)

    def attempt_claim(volunteer: str) -> dict:
        return pickups_handler(
            _event(
                "POST",
                {
                    "volunteerName": volunteer,
                    "pointId": point_id,
                    "shelterId": shelter_id,
                    "itemType": "blankets",
                    "quantity": 7,
                },
            )
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt_claim, ["Volunteer A", "Volunteer B"]))

    statuses = sorted(r["statusCode"] for r in results)
    assert statuses == [201, 409]

    cp_item = dynamodb_tables.Table("CollectionPoints").get_item(Key={"pointId": point_id})["Item"]
    assert int(cp_item["blanketsAvailable"]) == 3

    pickups = dynamodb_tables.Table("Pickups").scan()["Items"]
    assert len(pickups) == 1
    assert pickups[0]["status"] == "CLAIMED"


def test_cancel_restores_inventory_once_and_rejects_duplicate_cancel(dynamodb_tables):
    point_id, shelter_id = _seed_pair(jackets_available=10)

    claim_resp = pickups_handler(
        _event(
            "POST",
            {
                "volunteerName": "Jordan",
                "pointId": point_id,
                "shelterId": shelter_id,
                "itemType": "jackets",
                "quantity": 4,
            },
        )
    )
    assert claim_resp["statusCode"] == 201
    pickup_id = json.loads(claim_resp["body"])["pickup"]["pickupId"]

    cancel_resp = pickups_handler(
        _event("PATCH", {"status": "CANCELLED"}, path_params={"pickupId": pickup_id})
    )
    assert cancel_resp["statusCode"] == 200
    assert json.loads(cancel_resp["body"])["pickup"]["status"] == "CANCELLED"

    cp_item = dynamodb_tables.Table("CollectionPoints").get_item(Key={"pointId": point_id})["Item"]
    assert int(cp_item["jacketsAvailable"]) == 10

    dup_cancel = pickups_handler(
        _event("PATCH", {"status": "CANCELLED"}, path_params={"pickupId": pickup_id})
    )
    assert dup_cancel["statusCode"] == 409


def test_delivery_decrements_shelter_need_and_clamps_at_zero(dynamodb_tables):
    point_id, shelter_id = _seed_pair(blankets_available=30)

    claim_resp = pickups_handler(
        _event(
            "POST",
            {
                "volunteerName": "Sam",
                "pointId": point_id,
                "shelterId": shelter_id,
                "itemType": "blankets",
                "quantity": 20,
            },
        )
    )
    pickup_id = json.loads(claim_resp["body"])["pickup"]["pickupId"]

    transit_resp = pickups_handler(
        _event("PATCH", {"status": "IN_TRANSIT"}, path_params={"pickupId": pickup_id})
    )
    assert transit_resp["statusCode"] == 200

    deliver_resp = pickups_handler(
        _event("PATCH", {"status": "DELIVERED"}, path_params={"pickupId": pickup_id})
    )
    assert deliver_resp["statusCode"] == 200
    assert json.loads(deliver_resp["body"])["pickup"]["status"] == "DELIVERED"

    shelter = dynamodb_tables.Table("Shelters").get_item(Key={"shelterId": shelter_id})["Item"]
    assert int(shelter["blanketsNeeded"]) == 0
