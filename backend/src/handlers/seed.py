"""Optional starter-data seeder for CollectionPoints and Shelters."""

import argparse
import sys
from typing import Any

from botocore.exceptions import ClientError

from common.config import get_collection_points_table_name, get_shelters_table_name
from common.db import get_dynamodb_client, get_table, utc_now_iso

STARTER_COLLECTION_POINTS = [
    {
        "pointId": "cp-downtown-hub",
        "name": "Downtown Civic Center",
        "location": "210 Market St, Suite 100",
        "blanketsAvailable": 45,
        "jacketsAvailable": 30,
    },
    {
        "pointId": "cp-northside-library",
        "name": "Northside Branch Library",
        "location": "840 Cedar Ave",
        "blanketsAvailable": 28,
        "jacketsAvailable": 22,
    },
    {
        "pointId": "cp-east-depot",
        "name": "Eastside Community Depot",
        "location": "1450 Industrial Way",
        "blanketsAvailable": 60,
        "jacketsAvailable": 40,
    },
]

STARTER_SHELTERS = [
    {
        "shelterId": "sh-harbor-light",
        "name": "Harbor Light Warming Center",
        "location": "42 Dockside Blvd",
        "blanketsNeeded": 35,
        "jacketsNeeded": 20,
        "urgency": "HIGH",
    },
    {
        "shelterId": "sh-st-jude-annex",
        "name": "St. Jude Overnight Annex",
        "location": "318 Oakwood Rd",
        "blanketsNeeded": 20,
        "jacketsNeeded": 15,
        "urgency": "MEDIUM",
    },
    {
        "shelterId": "sh-valley-refuge",
        "name": "Valley Family Refuge",
        "location": "905 Pinecrest Ln",
        "blanketsNeeded": 12,
        "jacketsNeeded": 10,
        "urgency": "LOW",
    },
]


def seed_tables() -> dict[str, int]:
    """Idempotently insert starter collection points and shelters."""
    now = utc_now_iso()
    client = get_dynamodb_client()
    points_table = get_table(get_collection_points_table_name())
    shelters_table = get_table(get_shelters_table_name())

    inserted_points = 0
    for item in STARTER_COLLECTION_POINTS:
        record = {**item, "updatedAt": now}
        try:
            points_table.put_item(
                Item=record,
                ConditionExpression="attribute_not_exists(pointId)",
            )
            inserted_points += 1
        except client.exceptions.ConditionalCheckFailedException:
            continue

    inserted_shelters = 0
    for item in STARTER_SHELTERS:
        record = {**item, "updatedAt": now}
        try:
            shelters_table.put_item(
                Item=record,
                ConditionExpression="attribute_not_exists(shelterId)",
            )
            inserted_shelters += 1
        except client.exceptions.ConditionalCheckFailedException:
            continue

    return {"collectionPointsInserted": inserted_points, "sheltersInserted": inserted_shelters}


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed Blanket Run DynamoDB tables with starter records.")
    parser.parse_args()
    try:
        counts = seed_tables()
        print(
            f"Seed complete: {counts['collectionPointsInserted']} collection points, "
            f"{counts['sheltersInserted']} shelters inserted."
        )
        return 0
    except ClientError as exc:
        print(f"Error seeding DynamoDB: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
