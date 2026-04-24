# Research backlog

Open questions, ordered by priority. Items move to closed/ once investigated.

## Near-term (after v1 ships)
- Does curve shape differ between city size tiers (metro / mid-size / small)?
- Does curve shape differ between historic centers and peripheries of the same city?
- Sensitivity: how do results change with buffer radius (250 m / 500 m / 1 km)?
- Sensitivity: how many random zones per city before the aggregate curve stabilises?

## Medium-term
- Adjacency analysis: if we allow combining adjacent parcels, how much does
  the large-size tail of the survival curve recover?
- Vacant vs built split: formalise "vacant" as low-coverage manzanas and run
  separate curves for land vs existing structures.
- Zoning overlay: intersect availability with land-use restrictions where
  authoritative data exists.
- Upgrade density proxy from OSM residential coverage to authoritative
  population grid data (e.g., INEGI AGEBs for Mexican cities).

## Long-term
- Market availability: integrate listings data to distinguish physical
  inventory from on-market supply.
- Price curves: at what price points does availability become the binding constraint?
- Longitudinal: does inventory shift year-over-year? (new construction, demolitions)
- Daytime vs nighttime population: static residential density misses
  commercial and mixed-use zones.
