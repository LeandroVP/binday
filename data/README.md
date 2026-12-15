# Supplement data

Collection dates for periods that a municipality's open data does not cover yet, transcribed from the official calendar ([ADR-0006](../docs/adr/0006-collection-data-pipeline.md)). The daily data job reads these files; official open data always wins, and a supplement date is used only after the last date of the open data for that zone.

One file per provider and year: `data/<providerId>/<year>.json`.

```json
{
  "providerId": "basel",
  "year": 2027,
  "source": "https://www.bs.ch/…",
  "zones": {
    "B": [
      { "date": "2027-01-05", "type": "household" },
      { "date": "2027-01-13", "type": "paper" }
    ]
  }
}
```

Rules, checked by the tests of every pull request: valid provider, `source` is a URL, zone keys are upper-case codes, every date lies in `year`, waste types come from the shared list, no duplicates. When the open data catches up, the job raises a "supplement redundant" alert and the file can be removed.
