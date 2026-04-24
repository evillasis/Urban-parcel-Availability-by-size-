"""End-to-end pipeline orchestration."""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

from upa.metrics import coverage_stats, survival_curve
from upa.osm import fetch_zone_data
from upa.plotting import plot_single_zone

logger = logging.getLogger(__name__)


def _setup_logging(level: str = "INFO") -> None:
    logging.basicConfig(
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        datefmt="%H:%M:%S",
        level=getattr(logging, level.upper(), logging.INFO),
    )


def _load_config(config_path: str | Path) -> dict:
    with open(config_path) as fh:
        cfg = yaml.safe_load(fh)
    return cfg


def _config_hash(cfg: dict) -> str:
    raw = json.dumps(cfg, sort_keys=True, default=str).encode()
    return hashlib.sha256(raw).hexdigest()[:12]


def _buffer_area_m2(radius_m: float) -> float:
    return math.pi * radius_m ** 2


def run_single_zone(
    config_path: str | Path,
    zone_id: str,
    output_root: str | Path = "outputs",
) -> dict[str, Any]:
    """
    Run the single-zone pipeline for one configured zone.

    Fetches OSM data, computes survival curves, writes a PNG + CSV, and returns
    a metadata dict suitable for JSON serialisation.

    Parameters
    ----------
    config_path:
        Path to a YAML config file (see ``config/zones.example.yaml``).
    zone_id:
        Must match one of the ``zones[].id`` values in the config.
    output_root:
        Root directory for outputs. Outputs go to ``<output_root>/<run_id>/``.

    Returns
    -------
    Metadata dict containing run parameters, coverage stats, and output paths.
    """
    cfg = _load_config(config_path)
    crs: str = cfg.get("project_crs", "EPSG:3857")
    thresholds: list[float] = cfg.get("thresholds_m2", [50, 100, 200, 500, 1000, 2000, 5000])

    # Locate the requested zone
    zone_cfg = next((z for z in cfg.get("zones", []) if z["id"] == zone_id), None)
    if zone_cfg is None:
        raise ValueError(
            f"Zone '{zone_id}' not found in config. "
            f"Available: {[z['id'] for z in cfg.get('zones', [])]}"
        )

    lat = zone_cfg["centroid"]["lat"]
    lon = zone_cfg["centroid"]["lon"]
    radius_m: float = zone_cfg.get("radius_m", cfg.get("sampling", {}).get("buffer_radius_m", 500))
    description: str = zone_cfg.get("description", "")

    run_id = f"{zone_id}_{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
    output_dir = Path(output_root) / run_id
    output_dir.mkdir(parents=True, exist_ok=True)

    logger.info("=== run_single_zone: %s ===", run_id)
    logger.info("CRS: %s | radius: %.0f m | thresholds: %s", crs, radius_m, thresholds)

    buildings, blocks = fetch_zone_data(lat, lon, radius_m, crs)

    buf_area = _buffer_area_m2(radius_m)
    stats = coverage_stats(buildings, blocks, buf_area)
    logger.info(
        "Coverage stats: %d buildings (coverage=%.2f), %d blocks",
        stats["n_buildings"],
        stats["building_coverage_ratio"],
        stats["n_blocks"],
    )

    if stats["n_buildings"] == 0:
        logger.warning(
            "Zone %s has no buildings — survival curve will be empty. "
            "Try a denser urban area.",
            zone_id,
        )
    if stats["n_blocks"] == 0:
        logger.warning("Zone %s has no blocks derived from street network.", zone_id)

    b_curve = survival_curve(buildings, thresholds)
    bl_curve = survival_curve(blocks, thresholds)

    png_path = plot_single_zone(b_curve, bl_curve, zone_id, output_dir, description)

    metadata: dict[str, Any] = {
        "run_id": run_id,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "config_path": str(config_path),
        "config_hash": _config_hash(cfg),
        "zone_id": zone_id,
        "description": description,
        "centroid": {"lat": lat, "lon": lon},
        "radius_m": radius_m,
        "crs": crs,
        "thresholds_m2": thresholds,
        "coverage_stats": stats,
        "output_dir": str(output_dir),
        "outputs": {
            "plot_png": str(png_path),
            "buildings_csv": str(output_dir / f"{zone_id}_survival_curve.csv"),
        },
    }

    meta_path = output_dir / "metadata.json"
    with open(meta_path, "w") as fh:
        json.dump(metadata, fh, indent=2, default=str)
    logger.info("Metadata written: %s", meta_path)
    logger.info("=== run complete: %s ===", run_id)

    return metadata


def _main(argv: list[str] | None = None) -> None:
    _setup_logging()
    parser = argparse.ArgumentParser(
        description="urban-parcel-availability — single-zone pipeline"
    )
    parser.add_argument("--config", required=True, help="Path to zones YAML config")
    parser.add_argument("--zone", required=True, help="Zone ID to process")
    parser.add_argument("--output", default="outputs", help="Output root directory")
    args = parser.parse_args(argv)

    meta = run_single_zone(args.config, args.zone, args.output)
    print(json.dumps(meta, indent=2, default=str))


if __name__ == "__main__":
    _main(sys.argv[1:])
