"""Build standalone zip deployment packages for each Blanket Run Lambda handler."""

import argparse
from pathlib import Path
import shutil
import sys
import zipfile

HANDLER_NAMES = (
    "dashboard",
    "collection_points",
    "shelters",
    "pickups",
    "intake",
)


def build_handler_zips(src_dir: Path, dist_dir: Path) -> list[Path]:
    """Create one standalone zip archive per handler under dist_dir."""
    if dist_dir.exists():
        shutil.rmtree(dist_dir)
    dist_dir.mkdir(parents=True, exist_ok=True)

    built_files: list[Path] = []
    common_dir = src_dir / "common"
    handlers_dir = src_dir / "handlers"

    for handler_name in HANDLER_NAMES:
        zip_path = dist_dir / f"{handler_name}.zip"
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for file_path in sorted(common_dir.rglob("*.py")):
                if "__pycache__" in file_path.parts:
                    continue
                archive.write(file_path, arcname=file_path.relative_to(src_dir))

            init_file = handlers_dir / "__init__.py"
            archive.write(init_file, arcname=init_file.relative_to(src_dir))

            handler_file = handlers_dir / f"{handler_name}.py"
            archive.write(handler_file, arcname=handler_file.relative_to(src_dir))

        built_files.append(zip_path)

    # Also build a single unified Lambda bundle for Console single-function deployments.
    unified_zip = dist_dir / "blanket_run_api.zip"
    with zipfile.ZipFile(unified_zip, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for file_path in sorted(src_dir.rglob("*.py")):
            if "__pycache__" in file_path.parts:
                continue
            archive.write(file_path, arcname=file_path.relative_to(src_dir))
    built_files.append(unified_zip)

    return built_files


def main() -> int:
    parser = argparse.ArgumentParser(description="Package standalone AWS Lambda zip files.")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parent / "dist"),
        help="Output directory for generated zip archives.",
    )
    args = parser.parse_args()

    backend_dir = Path(__file__).resolve().parent
    src_dir = backend_dir / "src"
    built = build_handler_zips(src_dir, Path(args.out_dir))
    for path in built:
        print(f"Created {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
