# Runbook: Basel supplement for the next year

**When:** the daily data job logs `ALERT supplement_needed` (60 days before the earliest zone ends; for Basel this means from the beginning of November), or Basel's open data does not yet cover the next year.

**Who:** a maintainer, about 15 minutes. Needs Node 24 and `pdftotext` (Poppler or Xpdf) on the path.

## Steps

1. **Download the nine zone PDFs** of the new year from <https://www.bs.ch/themen/umwelt-und-bauen/abfall-und-sauberkeit/abfallabfuhr> into a new empty folder, named `A.pdf` to `H.pdf` and `GUF.pdf` (the PDF called "Zone G-UF" is `GUF.pdf`).
2. **Prove the parser on the previous year,** whose dates are in the open data, using that year's PDFs from the same page (or a web archive copy):

   ```sh
   node tools/basel-calendar/verify.mjs 2026 path/to/pdf2026
   ```

   Every zone must say `identical`. If not, stop: the layout has probably changed, and the parser must be adapted before its output is trusted.
3. **Generate the supplement:**

   ```sh
   node tools/basel-calendar/generate.mjs 2028 path/to/pdf2028 data/basel/2028.json
   ```

   The parser stops with an error on any cell it cannot interpret. Read its summary: household weekdays and the "no collection" holidays per zone must match the PDFs.
4. **Check by eye** against one zone's PDF: the paper and carton rhythm, any skipped date, the metal, bulky and inert dates, and the green-waste months. The counts per type should be close to the previous year's (the printed calendar changes occasionally, for example paper and carton moved to every two weeks in 2027).
5. **Run the tests** (`npm run test:unit -w functions` checks the file against the schema), then open a pull request with the new file. The `ci` check validates it.
6. After the merge and the next deployment, the daily job uses the file; the `supplement_needed` alert stops.

## Later

When Basel's open data covers the year, the job logs `supplement_redundant`. The file can then be deleted in a pull request.

## How the supplement is used

The official open data always wins: a supplement date is only used after the last open-data date of that zone ([ADR-0006](../adr/0006-collection-data-pipeline.md)). Household waste is a weekday rule in the PDFs; the parser expands it to dates and removes the holidays listed as "no collection".
