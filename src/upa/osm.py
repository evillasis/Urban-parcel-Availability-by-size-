"""OSM data fetching and block geometry derivation."""

from __future__ import annotations

import logging
from typing import Optional

import geopandas as gpd
import osmnx as ox
from pyproj import CRS
from shapely.geometry import Point, MultiPolygon, Polygon
from shapely.ops import polygonize, unary_union

logger = logging.getLogger(__name__)

# Blocks larger than this are filtered as parks / institutional land / artifacts.
_MAX_BLOCK_AREA_M2 = 500_000  # 0.5 km²


def _buffer_geometry(lat: float, lon: float, radius_m: float, crs: str) -> gpd.GeoDataFrame:
    """Return a GeoDataFrame containing a single circular buffer polygon."""
    point_wgs84 = Point(lon, lat)
    gdf_pt = gpd.GeoDataFrame(geometry=[point_wgs84], crs="EPSG:4326")
    gdf_proj = gdf_pt.to_crs(crs)
    buffer = gdf_proj.geometry.iloc[0].buffer(radius_m)
    return gpd.GeoDataFrame(geometry=[buffer], crs=crs)


def fetch_buildings(
    lat: float,
    lon: float,
    radius_m: float,
    crs: str = "EPSG:3857",
) -> gpd.GeoDataFrame:
    """
    Fetch building footprints from OSM for a circular buffer zone.

    Returns a GeoDataFrame of building polygons in the requested CRS with an
    ``area_m2`` column. Empty zones are returned with a warning.
    """
    logger.info("Fetching buildings: lat=%.4f lon=%.4f radius=%dm", lat, lon, radius_m)
    try:
        gdf = ox.features_from_point(
            (lat, lon),
            tags={"building": True},
            dist=radius_m,
        )
    except Exception as exc:
        logger.warning("OSM building fetch failed (%s) — returning empty GeoDataFrame", exc)
        return gpd.GeoDataFrame(columns=["geometry", "area_m2"], crs=crs)

    if gdf.empty:
        logger.warning("No buildings found within %.0f m of (%.4f, %.4f)", radius_m, lat, lon)
        return gpd.GeoDataFrame(columns=["geometry", "area_m2"], crs=crs)

    # Keep only polygon geometries (discard nodes/lines that may appear)
    gdf = gdf[gdf.geometry.geom_type.isin(["Polygon", "MultiPolygon"])].copy()
    gdf = gdf.to_crs(crs)

    # Clip to the circular buffer
    buffer_gdf = _buffer_geometry(lat, lon, radius_m, crs)
    gdf = gpd.clip(gdf, buffer_gdf)
    gdf = gdf[~gdf.geometry.is_empty].copy()

    gdf["area_m2"] = gdf.geometry.area
    gdf = gdf[["geometry", "area_m2"]].reset_index(drop=True)

    logger.info("Buildings fetched: %d features", len(gdf))
    return gdf


def _derive_blocks_from_graph(
    lat: float,
    lon: float,
    radius_m: float,
    crs: str,
) -> gpd.GeoDataFrame:
    """
    Polygonise the street network to derive block ('manzana') geometries.

    Returns a GeoDataFrame of block polygons in the requested CRS.
    """
    # Fetch a slightly larger area so edge blocks are fully formed
    fetch_radius = radius_m * 1.3
    logger.info("Fetching street graph for block derivation (radius=%.0f m)", fetch_radius)
    try:
        G = ox.graph_from_point(
            (lat, lon),
            dist=fetch_radius,
            network_type="all",
            retain_all=False,
        )
    except Exception as exc:
        logger.warning("Street graph fetch failed (%s) — returning empty block GeoDataFrame", exc)
        return gpd.GeoDataFrame(columns=["geometry", "area_m2"], crs=crs)

    # Project the graph to the target CRS
    G_proj = ox.project_graph(G, to_crs=crs)
    _, edges = ox.graph_to_gdfs(G_proj)

    # Polygonise the edge geometries
    lines = edges.geometry.tolist()
    merged = unary_union(lines)
    polys = list(polygonize(merged))

    if not polys:
        logger.warning("No blocks derived from street network")
        return gpd.GeoDataFrame(columns=["geometry", "area_m2"], crs=crs)

    blocks = gpd.GeoDataFrame(geometry=polys, crs=crs)

    # Clip to analysis buffer
    buffer_gdf = _buffer_geometry(lat, lon, radius_m, crs)
    blocks = gpd.clip(blocks, buffer_gdf)
    blocks = blocks[~blocks.geometry.is_empty].copy()

    blocks["area_m2"] = blocks.geometry.area

    # Drop oversized polygons (parks, campuses, artifact hulls)
    before = len(blocks)
    blocks = blocks[blocks["area_m2"] <= _MAX_BLOCK_AREA_M2].copy()
    dropped = before - len(blocks)
    if dropped:
        logger.info("Dropped %d block(s) > %.0f m² (parks / artifacts)", dropped, _MAX_BLOCK_AREA_M2)

    blocks = blocks[["geometry", "area_m2"]].reset_index(drop=True)
    logger.info("Blocks derived: %d features", len(blocks))
    return blocks


def fetch_zone_data(
    lat: float,
    lon: float,
    radius_m: float,
    crs: str = "EPSG:3857",
) -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    """
    Fetch and return (buildings, blocks) for a circular analysis zone.

    Parameters
    ----------
    lat, lon:
        Centre of the analysis zone in WGS-84 decimal degrees.
    radius_m:
        Buffer radius in metres.
    crs:
        Target projected CRS for metric calculations (e.g. ``"EPSG:3857"``
        or ``"EPSG:6372"`` for Mexico).

    Returns
    -------
    buildings : GeoDataFrame
        Building footprint polygons with ``area_m2`` column.
    blocks : GeoDataFrame
        Block polygons with ``area_m2`` column, filtered to ≤ 0.5 km².
    """
    buildings = fetch_buildings(lat, lon, radius_m, crs)
    blocks = _derive_blocks_from_graph(lat, lon, radius_m, crs)
    return buildings, blocks
