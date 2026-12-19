"""Unified AWS Lambda entrypoint routing API Gateway v1/v2 and Function URL requests."""

from typing import Any

from common.http import error_response, get_http_method, response
from handlers.collection_points import lambda_handler as collection_points_handler
from handlers.dashboard import lambda_handler as dashboard_handler
from handlers.intake import lambda_handler as intake_handler
from handlers.pickups import lambda_handler as pickups_handler
from handlers.shelters import lambda_handler as shelters_handler


def _extract_path(event: dict[str, Any]) -> str:
    raw_path = event.get("rawPath") or event.get("path") or "/"
    stage = (event.get("requestContext") or {}).get("stage")
    if isinstance(stage, str) and stage and stage != "$default":
        prefix = f"/{stage}"
        if raw_path == prefix:
            return "/"
        if raw_path.startswith(f"{prefix}/"):
            return raw_path[len(prefix) :]
    return raw_path


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Dispatch incoming API Gateway / Function URL requests to the matching handler."""
    method = get_http_method(event)
    if method == "OPTIONS":
        return response(200, {"ok": True})

    path = _extract_path(event)
    segments = [seg for seg in path.split("/") if seg]
    if not segments:
        return error_response(404, "Route not found.", code="NOT_FOUND")

    resource = segments[0]
    existing_params = dict(event.get("pathParameters") or {})
    routed_event = dict(event)

    if resource == "dashboard" and len(segments) == 1:
        return dashboard_handler(routed_event, context)

    if resource == "intake" and len(segments) == 2 and segments[1] in ("supply", "shelter"):
        routed_event["path"] = path
        return intake_handler(routed_event, context)

    if resource == "collection-points" and len(segments) <= 2:
        if len(segments) == 2:
            existing_params.setdefault("pointId", segments[1])
            routed_event["pathParameters"] = existing_params
        return collection_points_handler(routed_event, context)

    if resource == "shelters" and len(segments) <= 3:
        if len(segments) == 1 or len(segments) == 2 or (len(segments) == 3 and segments[2] == "needs"):
            if len(segments) >= 2:
                existing_params.setdefault("shelterId", segments[1])
                routed_event["pathParameters"] = existing_params
            return shelters_handler(routed_event, context)

    if resource in ("pickups", "claims") and len(segments) <= 3:
        if len(segments) == 1 or len(segments) == 2 or (len(segments) == 3 and segments[2] in ("status", "reroute")):
            if len(segments) >= 2:
                existing_params.setdefault("pickupId", segments[1])
                routed_event["pathParameters"] = existing_params
            routed_event["path"] = path
            return pickups_handler(routed_event, context)

    return error_response(404, f"Route '{path}' not found.", code="NOT_FOUND")
