"""Tests for seed.py, GET /dashboard, POST /claims, PATCH /shelters/{id}/needs, and PATCH /claims/{id}/status."""

import importlib.util
import json
from pathlib import Path

from handlers.dashboard import lambda_handler as dashboard_handler
from handlers.pickups import lambda_handler as pickups_handler
from handlers.shelters import lambda_handler as shelters_handler


def _load_root_seed_module():
    seed_path = Path(__file__).resolve().parents[1] / "seed.py"
    spec = importlib.util.spec_from_file_location("backend_seed", seed_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_seed_populates_three_points_three_shelters_and_zero_pickups(dynamodb_tables):
    seed_mod = _load_root_seed_module()
    counts = seed_mod.seed_tables()
    assert counts["collectionPointsInserted"] == 3
    assert counts["sheltersInserted"] == 3

    dash_resp = dashboard_handler({"httpMethod": "GET"})
    assert dash_resp["statusCode"] == 200
    assert dash_resp["headers"]["Access-Control-Allow-Origin"] == "*"

    data = json.loads(dash_resp["body"])
    assert len(data["collectionPoints"]) == 3
    assert len(data["shelters"]) == 3
    assert data["pickups"] == []


def test_claims_needs_and_status_routes_with_cors(dynamodb_tables):
    seed_mod = _load_root_seed_module()
    seed_mod.seed_tables()

    # POST /claims via pathParameters={"id": ...} absent
    claim_resp = pickups_handler(
        {
            "httpMethod": "POST",
            "path": "/claims",
            "pathParameters": None,
            "body": json.dumps(
                {
                    "volunteerName": "Priya",
                    "pointId": "cp-downtown-hub",
                    "shelterId": "sh-harbor-light",
                    "itemType": "blankets",
                    "quantity": 15,
                }
            ),
        }
    )
    assert claim_resp["statusCode"] == 201
    assert claim_resp["headers"]["Access-Control-Allow-Origin"] == "*"
    pickup_id = json.loads(claim_resp["body"])["pickup"]["pickupId"]

    # PATCH /claims/{id}/status -> IN_TRANSIT
    transit_resp = pickups_handler(
        {
            "httpMethod": "PATCH",
            "path": f"/claims/{pickup_id}/status",
            "pathParameters": {"id": pickup_id},
            "body": json.dumps({"status": "IN_TRANSIT"}),
        }
    )
    assert transit_resp["statusCode"] == 200
    assert json.loads(transit_resp["body"])["pickup"]["status"] == "IN_TRANSIT"

    # PATCH /shelters/{id}/needs -> reduce blanketsNeeded to 10 (< 15 in transit)
    needs_resp = shelters_handler(
        {
            "httpMethod": "PATCH",
            "path": "/shelters/sh-harbor-light/needs",
            "pathParameters": {"id": "sh-harbor-light"},
            "body": json.dumps({"blanketsNeeded": 10}),
        }
    )
    assert needs_resp["statusCode"] == 200
    assert needs_resp["headers"]["Access-Control-Allow-Origin"] == "*"
    needs_data = json.loads(needs_resp["body"])
    assert len(needs_data["flaggedPickups"]) == 1
    assert "REROUTE WARNING" in needs_data["flaggedPickups"][0]["alertMessage"]

    # PATCH /claims/{id}/status -> CANCELLED restores blanketsAvailable to 45
    cancel_resp = pickups_handler(
        {
            "httpMethod": "PATCH",
            "path": f"/claims/{pickup_id}/status",
            "pathParameters": {"id": pickup_id},
            "body": json.dumps({"status": "CANCELLED"}),
        }
    )
    assert cancel_resp["statusCode"] == 200
    assert cancel_resp["headers"]["Access-Control-Allow-Origin"] == "*"
    hub = dynamodb_tables.Table("CollectionPoints").get_item(
        Key={"pointId": "cp-downtown-hub"}
    )["Item"]
    assert int(hub["blanketsAvailable"]) == 45


def test_unified_lambda_router_handles_apigw_v2_and_stage_prefix(dynamodb_tables):
    from lambda_function import lambda_handler

    seed_mod = _load_root_seed_module()
    seed_mod.seed_tables()

    dash = lambda_handler(
        {
            "rawPath": "/Prod/dashboard",
            "requestContext": {"stage": "Prod", "http": {"method": "GET"}},
        }
    )
    assert dash["statusCode"] == 200
    assert len(json.loads(dash["body"])["collectionPoints"]) == 3

    claim = lambda_handler(
        {
            "rawPath": "/claims",
            "requestContext": {"stage": "$default", "http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "volunteerName": "Ari",
                    "pointId": "cp-downtown-hub",
                    "shelterId": "sh-harbor-light",
                    "itemType": "jackets",
                    "quantity": 5,
                }
            ),
        }
    )
    assert claim["statusCode"] == 201
    pickup_id = json.loads(claim["body"])["pickup"]["pickupId"]

    transit = lambda_handler(
        {
            "rawPath": f"/claims/{pickup_id}/status",
            "requestContext": {"stage": "$default", "http": {"method": "PATCH"}},
            "body": json.dumps({"status": "IN_TRANSIT"}),
        }
    )
    assert transit["statusCode"] == 200
    assert json.loads(transit["body"])["pickup"]["status"] == "IN_TRANSIT"

