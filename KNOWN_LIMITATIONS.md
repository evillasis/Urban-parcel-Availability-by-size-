# Known limitations

What this method can and cannot tell you. Read before interpreting results.

## Data coverage
- OpenStreetMap building-footprint completeness is uneven across cities.
  Coverage is strong in major global metros and variable elsewhere. Per-run
  coverage statistics are logged with each pipeline output; low-coverage
  zones may produce spurious scarcity signals.
- Block ("manzana") geometry is derived from the street network via
  polygonisation, not from authoritative cadastral data. Blocks larger than
  0.5 km² are filtered as likely parks or artifacts, but edge cases remain.

## Methodological
- Circular buffers approximate analysis zones but do not respect real-world
  barriers (highways, rivers, rail corridors).
- The density proxy used for zone filtering is static residential/building
  coverage. It misses commercial density, tourism, and daytime worker inflow.
- Building footprint area ≠ usable floor area (ignores vertical stacking,
  multi-tenant structures).
- Parcel size ≠ buildable area (ignores setbacks, height limits, zoning).

## Scope exclusions (intentional, not bugs)
- No market availability: "a feature exists" is not "it is for sale or lease".
- No adjacency: two small adjacent parcels count as two features, not one.
- No price, cost, or economic dimension.
