# urban-parcel-availability

A Python toolkit for analysing how the availability of parcels and building
footprints of a minimum size varies across densely populated urban areas.

## Research question

In densely populated urban areas, does the share of parcels and buildings
meeting a minimum size threshold decrease as the threshold grows? The tool
computes **survival curves** — share of features with area ≥ T for a range
of thresholds T — and aggregates them across randomly sampled zones.

## Method (v1)

1. Define an analysis zone: a circular buffer of radius R around a centroid.
2. Fetch building footprints from OpenStreetMap. Derive block geometries
   ("manzanas") by polygonizing the local street network and clipping to the
   buffer.
3. Filter blocks larger than 0.5 km² (parks, large institutional land, artifacts).
4. Compute a survival curve for buildings and a separate one for blocks.
5. For aggregate analysis, draw N random centroids inside a city polygon,
   filter for building-coverage density, and aggregate curves with P25/P50/P75 bands.

## Install

```bash
pip install -e .
```

## Run

```bash
python -m upa.pipeline --config config/zones.example.yaml
```

## Repo layout

See the top-level directory listing. `RESEARCH_BACKLOG.md` lists open questions;
`KNOWN_LIMITATIONS.md` documents what this method cannot tell you.

## Data sources

OpenStreetMap via `osmnx`. No authenticated APIs required.
