"""Tests for public /intake/supply and /intake/shelter endpoints."""

import json

from lambda_function import lambda_handler


def test_public_supply_and_shelter_intake_appear_on_dashboard(dynamodb_tables):
    supply_resp = lambda_handler(
        {
            "rawPath": "/intake/supply",
            "requestContext": {"stage": "$default", "http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "name": "St. Mark Parish Hall",
                    "location": "45 Maple Ave",
                    "contactName": "Elena",
                    "contactPhone": "555-0142",
                    "blanketsAvailable": 24,
                    "jacketsAvailable": 12,
                    "notes": "Side entrance before 6 PM",
                }
            ),
        }
    )
    assert supply_resp["statusCode"] == 201
    assert supply_resp["headers"]["Access-Control-Allow-Origin"] == "*"
    supply_item = json.loads(supply_resp["body"])["collectionPoint"]
    assert supply_item["name"] == "St. Mark Parish Hall"
    assert supply_item["contactName"] == "Elena"
    assert supply_item["source"] == "PUBLIC_INTAKE"

    shelter_resp = lambda_handler(
        {
            "rawPath": "/intake/shelter",
            "requestContext": {"stage": "$default", "http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "name": "Riverfront Warming Shelter",
                    "location": "19 River Rd",
                    "contactName": "Marcus",
                    "contactPhone": "555-0199",
                    "blanketsNeeded": 30,
                    "jacketsNeeded": 15,
                    "urgency": "HIGH",
                    "notes": "Night desk open 24h",
                }
            ),
        }
    )
    assert shelter_resp["statusCode"] == 201
    assert shelter_resp["headers"]["Access-Control-Allow-Origin"] == "*"
    shelter_item = json.loads(shelter_resp["body"])["shelter"]
    assert shelter_item["urgency"] == "HIGH"
    assert shelter_item["source"] == "PUBLIC_INTAKE"

    dash = lambda_handler(
        {
            "rawPath": "/dashboard",
            "requestContext": {"stage": "$default", "http": {"method": "GET"}},
        }
    )
    dash_data = json.loads(dash["body"])
    assert len(dash_data["collectionPoints"]) == 1
    assert len(dash_data["shelters"]) == 1


def test_intake_rejects_zero_quantity_submissions(dynamodb_tables):
    resp = lambda_handler(
        {
            "rawPath": "/intake/supply",
            "requestContext": {"stage": "$default", "http": {"method": "POST"}},
            "body": json.dumps(
                {
                    "name": "Empty Hub",
                    "location": "1 Zero St",
                    "contactName": "Pat",
                    "contactPhone": "555-0100",
                    "blanketsAvailable": 0,
                    "jacketsAvailable": 0,
                }
            ),
        }
    )
    assert resp["statusCode"] == 400
