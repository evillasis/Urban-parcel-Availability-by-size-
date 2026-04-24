"""Survival curve computation and coverage statistics."""

from __future__ import annotations

from typing import Sequence

import geopandas as gpd
import pandas as pd


def survival_curve(
    gdf: gpd.GeoDataFrame,
    thresholds: Sequence[float],
) -> pd.DataFrame:
    """
    Compute a survival curve: for each threshold T, the share of features with area ≥ T.

    Parameters
    ----------
    gdf:
        GeoDataFrame with an ``area_m2`` column.
    thresholds:
        Sequence of area thresholds in m².

    Returns
    -------
    DataFrame with columns ``threshold_m2``, ``count_ge``, ``share_ge``.
    An empty input GeoDataFrame returns a DataFrame with ``share_ge`` = NaN.
    """
    n_total = len(gdf)
    rows = []
    for t in thresholds:
        if n_total == 0:
            rows.append({"threshold_m2": t, "count_ge": 0, "share_ge": float("nan")})
        else:
            count_ge = int((gdf["area_m2"] >= t).sum())
            rows.append(
                {
                    "threshold_m2": float(t),
                    "count_ge": count_ge,
                    "share_ge": count_ge / n_total,
                }
            )
    return pd.DataFrame(rows)


def coverage_stats(
    buildings: gpd.GeoDataFrame,
    blocks: gpd.GeoDataFrame,
    buffer_area_m2: float,
) -> dict:
    """
    Return a dict of data-coverage statistics for a single analysis zone.

    Parameters
    ----------
    buildings, blocks:
        GeoDataFrames with ``area_m2`` columns (may be empty).
    buffer_area_m2:
        Total area of the analysis buffer in m².
    """
    n_buildings = len(buildings)
    n_blocks = len(blocks)

    building_footprint_m2 = float(buildings["area_m2"].sum()) if n_buildings else 0.0
    block_footprint_m2 = float(blocks["area_m2"].sum()) if n_blocks else 0.0

    building_coverage_ratio = (
        building_footprint_m2 / buffer_area_m2 if buffer_area_m2 > 0 else 0.0
    )
    block_coverage_ratio = (
        block_footprint_m2 / buffer_area_m2 if buffer_area_m2 > 0 else 0.0
    )

    return {
        "n_buildings": n_buildings,
        "n_blocks": n_blocks,
        "building_footprint_m2": round(building_footprint_m2, 1),
        "block_footprint_m2": round(block_footprint_m2, 1),
        "buffer_area_m2": round(buffer_area_m2, 1),
        "building_coverage_ratio": round(building_coverage_ratio, 4),
        "block_coverage_ratio": round(block_coverage_ratio, 4),
    }
