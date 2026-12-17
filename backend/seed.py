"""Seed Blanket Run DynamoDB tables with 3 collection points, 3 shelters, and 0 pickups."""

import argparse
from pathlib import Path
import sys

SRC_DIR = Path(__file__).resolve().parent / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from botocore.exceptions import ClientError

from handlers.seed import (
    STARTER_COLLECTION_POINTS,
    STARTER_SHELTERS,
    seed_tables,
)

__all__ = ["STARTER_COLLECTION_POINTS", "STARTER_SHELTERS", "seed_tables", "main"]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Populate 3 sample collection points, 3 shelters, and 0 initial pickups into DynamoDB."
    )
    parser.parse_args()
    try:
        counts = seed_tables()
        print(
            f"Seed complete: {counts['collectionPointsInserted']} collection points, "
            f"{counts['sheltersInserted']} shelters inserted (0 pickups created)."
        )
        return 0
    except ClientError as exc:
        print(f"Error seeding DynamoDB: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
