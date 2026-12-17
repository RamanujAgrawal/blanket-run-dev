"""Shared DynamoDB client/resource helpers and serialization utilities."""

from datetime import datetime, timezone
from decimal import Decimal
import os
from typing import Any

import boto3
from boto3.dynamodb.types import TypeSerializer

_serializer = TypeSerializer()
_clients: dict[tuple[str | None, str | None], Any] = {}
_resources: dict[tuple[str | None, str | None], Any] = {}


def _connection_key() -> tuple[str | None, str | None]:
    return (
        os.environ.get("DYNAMODB_ENDPOINT_URL") or None,
        os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION") or None,
    )


def reset_clients() -> None:
    """Clear cached boto3 clients and resources (useful in test isolation)."""
    _clients.clear()
    _resources.clear()


def get_dynamodb_client():
    """Return a cached low-level DynamoDB client."""
    key = _connection_key()
    if key not in _clients:
        endpoint_url, region_name = key
        kwargs: dict[str, Any] = {}
        if endpoint_url:
            kwargs["endpoint_url"] = endpoint_url
        if region_name:
            kwargs["region_name"] = region_name
        _clients[key] = boto3.client("dynamodb", **kwargs)
    return _clients[key]


def get_dynamodb_resource():
    """Return a cached high-level DynamoDB resource."""
    key = _connection_key()
    if key not in _resources:
        endpoint_url, region_name = key
        kwargs: dict[str, Any] = {}
        if endpoint_url:
            kwargs["endpoint_url"] = endpoint_url
        if region_name:
            kwargs["region_name"] = region_name
        _resources[key] = boto3.resource("dynamodb", **kwargs)
    return _resources[key]


def get_table(table_name: str):
    """Return a DynamoDB Table resource for the given table name."""
    return get_dynamodb_resource().Table(table_name)


def serialize_value(value: Any) -> dict[str, Any]:
    """Serialize a Python value into a DynamoDB AttributeValue dictionary."""
    return _serializer.serialize(value)


def serialize_map(mapping: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Serialize a flat or nested Python mapping into DynamoDB AttributeValues."""
    return {k: _serializer.serialize(v) for k, v in mapping.items()}


def scan_all(table, **scan_kwargs: Any) -> list[dict[str, Any]]:
    """Scan all pages of a DynamoDB table using LastEvaluatedKey pagination."""
    items: list[dict[str, Any]] = []
    response = table.scan(**scan_kwargs)
    items.extend(response.get("Items", []))
    while "LastEvaluatedKey" in response:
        response = table.scan(
            ExclusiveStartKey=response["LastEvaluatedKey"],
            **scan_kwargs,
        )
        items.extend(response.get("Items", []))
    return items


def utc_now_iso() -> str:
    """Return the current UTC timestamp formatted as ISO-8601."""
    return datetime.now(timezone.utc).isoformat()


def decimal_to_native(obj: Any) -> Any:
    """Recursively convert DynamoDB Decimal values to int or float for JSON output."""
    if isinstance(obj, list):
        return [decimal_to_native(item) for item in obj]
    if isinstance(obj, dict):
        return {k: decimal_to_native(v) for k, v in obj.items()}
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    return obj
