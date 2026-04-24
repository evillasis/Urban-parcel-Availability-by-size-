"""Tests for metrics.py."""

import geopandas as gpd
import pytest
from shapely.geometry import box

from upa.metrics import survival_curve, coverage_stats


def _make_gdf(areas_m2: list[float]) -> gpd.GeoDataFrame:
    """Build a minimal GeoDataFrame with the given area values."""
    geoms = [box(0, 0, a**0.5, a**0.5) for a in areas_m2]
    gdf = gpd.GeoDataFrame(geometry=geoms, crs="EPSG:3857")
    gdf["area_m2"] = areas_m2
    return gdf


class TestSurvivalCurve:
    def test_basic(self):
        gdf = _make_gdf([50, 100, 200, 500])
        result = survival_curve(gdf, [50, 100, 200, 500, 1000])
        assert list(result["threshold_m2"]) == [50, 100, 200, 500, 1000]
        assert result.loc[result["threshold_m2"] == 50, "share_ge"].iloc[0] == pytest.approx(1.0)
        assert result.loc[result["threshold_m2"] == 100, "share_ge"].iloc[0] == pytest.approx(0.75)
        assert result.loc[result["threshold_m2"] == 1000, "share_ge"].iloc[0] == pytest.approx(0.0)

    def test_empty_gdf(self):
        gdf = gpd.GeoDataFrame(columns=["geometry", "area_m2"], crs="EPSG:3857")
        result = survival_curve(gdf, [100, 500])
        assert result["count_ge"].sum() == 0
        assert result["share_ge"].isna().all()

    def test_monotone_decreasing(self):
        import random
        random.seed(0)
        areas = [random.uniform(10, 3000) for _ in range(200)]
        gdf = _make_gdf(areas)
        thresholds = [50, 100, 200, 500, 1000, 2000, 5000]
        result = survival_curve(gdf, thresholds)
        shares = result["share_ge"].tolist()
        for i in range(len(shares) - 1):
            assert shares[i] >= shares[i + 1], "Survival curve must be non-increasing"


class TestCoverageStats:
    def test_basic(self):
        buildings = _make_gdf([100, 200])
        blocks = _make_gdf([500])
        stats = coverage_stats(buildings, blocks, buffer_area_m2=10_000)
        assert stats["n_buildings"] == 2
        assert stats["n_blocks"] == 1
        assert stats["building_footprint_m2"] == pytest.approx(300.0)
        assert stats["building_coverage_ratio"] == pytest.approx(0.03)

    def test_empty_inputs(self):
        empty = gpd.GeoDataFrame(columns=["geometry", "area_m2"], crs="EPSG:3857")
        stats = coverage_stats(empty, empty, buffer_area_m2=1000)
        assert stats["n_buildings"] == 0
        assert stats["building_coverage_ratio"] == 0.0
