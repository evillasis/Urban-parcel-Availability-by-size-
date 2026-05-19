# Urban-parcel-Availability-by-size-

## Meta department-level layoff & hiring tracker

Maps reported job cuts across **Reality Labs, Recruiting, Sales, Global
Operations, and Facebook (Family of Apps)** against ongoing AI job openings to
visualize the **net-headcount impact by division**.

### Run

```bash
python3 -m meta_layoff_tracker.tracker                       # print table
python3 -m meta_layoff_tracker.tracker --html random/dashboard.html
```

No third-party dependencies — pure Python standard library.

### Data

`meta_layoff_tracker/data/layoffs_hiring.json` holds an **illustrative**,
editable dataset assembled from publicly reported figures. Replace the numbers
with verified data from WARN / layoff filings and LinkedIn hiring trends, then
re-run. Use `--data PATH` to point at an alternate dataset.

### `random/`

Scratch folder for temporary work and throwaway output (e.g. generated
dashboards) before a proper project structure is finalized. Nothing in it is
considered stable.
