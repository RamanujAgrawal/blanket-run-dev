"""Pytest fixtures providing moto-backed DynamoDB tables matching Blanket Run schemas."""

from pathlib import Path
import sys

import boto3
from moto import mock_aws
import pytest

SRC_DIR = Path(__file__).resolve().parents[1] / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from common.db import reset_clients  # noqa: E402


@pytest.fixture
def dynamodb_tables(monkeypatch):
    """Create isolated CollectionPoints, Shelters, and Pickups tables inside moto."""
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
    monkeypatch.setenv("AWS_SECURITY_TOKEN", "testing")
    monkeypatch.setenv("AWS_SESSION_TOKEN", "testing")
    monkeypatch.setenv("AWS_DEFAULT_REGION", "us-east-1")
    monkeypatch.delenv("DYNAMODB_ENDPOINT_URL", raising=False)
    monkeypatch.setenv("COLLECTION_POINTS_TABLE", "CollectionPoints")
    monkeypatch.setenv("SHELTERS_TABLE", "Shelters")
    monkeypatch.setenv("PICKUPS_TABLE", "Pickups")

    reset_clients()
    with mock_aws():
        ddb = boto3.resource("dynamodb", region_name="us-east-1")
        ddb.create_table(
            TableName="CollectionPoints",
            KeySchema=[{"AttributeName": "pointId", "KeyType": "HASH"}],
            AttributeDefinitions=[{"AttributeName": "pointId", "AttributeType": "S"}],
            BillingMode="PAY_PER_REQUEST",
        )
        ddb.create_table(
            TableName="Shelters",
            KeySchema=[{"AttributeName": "shelterId", "KeyType": "HASH"}],
            AttributeDefinitions=[{"AttributeName": "shelterId", "AttributeType": "S"}],
            BillingMode="PAY_PER_REQUEST",
        )
        ddb.create_table(
            TableName="Pickups",
            KeySchema=[{"AttributeName": "pickupId", "KeyType": "HASH"}],
            AttributeDefinitions=[{"AttributeName": "pickupId", "AttributeType": "S"}],
            BillingMode="PAY_PER_REQUEST",
        )
        yield ddb
    reset_clients()
