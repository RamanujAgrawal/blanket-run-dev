"""HTTP request parsing and API Gateway response helpers."""

import base64
import json
from typing import Any

from common.config import get_allowed_origin
from common.db import decimal_to_native


class BadRequestError(ValueError):
    """Raised when incoming request payloads or parameters are invalid."""


def _cors_headers() -> dict[str, str]:
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": get_allowed_origin(),
        "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
    }


def response(status_code: int, body: Any) -> dict[str, Any]:
    """Build an API Gateway proxy integration response with CORS headers."""
    return {
        "statusCode": status_code,
        "headers": _cors_headers(),
        "body": json.dumps(decimal_to_native(body)),
    }


def error_response(
    status_code: int,
    message: str,
    code: str | None = None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build a structured JSON error response."""
    payload: dict[str, Any] = {"error": message}
    if code:
        payload["code"] = code
    if extra:
        payload.update(extra)
    return response(status_code, payload)


def get_http_method(event: dict[str, Any]) -> str:
    """Extract the uppercase HTTP method from API Gateway v1 or v2 events."""
    method = event.get("httpMethod")
    if not method:
        method = event.get("requestContext", {}).get("http", {}).get("method", "")
    return method.upper()


def get_path_param(event: dict[str, Any], name: str) -> str | None:
    """Extract a path parameter if present and non-empty."""
    params = event.get("pathParameters") or {}
    val = params.get(name)
    return val.strip() if isinstance(val, str) and val.strip() else None


def get_query_params(event: dict[str, Any]) -> dict[str, str]:
    """Extract query string parameters safely."""
    raw = event.get("queryStringParameters") or {}
    return {k: v for k, v in raw.items() if isinstance(v, str)}


def parse_json_body(event: dict[str, Any]) -> dict[str, Any]:
    """Parse and validate a JSON object body from an API Gateway event."""
    raw_body = event.get("body")
    if raw_body is None or raw_body == "":
        raise BadRequestError("Request body is required.")
    if event.get("isBase64Encoded"):
        try:
            raw_body = base64.b64decode(raw_body).decode("utf-8")
        except Exception as exc:
            raise BadRequestError("Invalid base64-encoded request body.") from exc
    try:
        parsed = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise BadRequestError("Request body must be valid JSON.") from exc
    if not isinstance(parsed, dict):
        raise BadRequestError("Request body must be a JSON object.")
    return parsed


def require_non_empty_str(data: dict[str, Any], field: str) -> str:
    """Validate and return a trimmed non-empty string field."""
    val = data.get(field)
    if not isinstance(val, str) or not val.strip():
        raise BadRequestError(f"'{field}' must be a non-empty string.")
    return val.strip()


def parse_int_field(
    value: Any,
    field_name: str,
    *,
    minimum: int = 0,
) -> int:
    """Validate an integer field (rejecting booleans, floats, and values below minimum)."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise BadRequestError(f"'{field_name}' must be an integer.")
    if value < minimum:
        comparator = "greater than 0" if minimum == 1 else f"at least {minimum}"
        raise BadRequestError(f"'{field_name}' must be {comparator}.")
    return value
