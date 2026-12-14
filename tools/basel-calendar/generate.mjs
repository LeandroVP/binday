#!/usr/bin/env node
// Builds a supplement file (data/basel/<year>.json) from the nine official zone PDFs.
// Usage: node tools/basel-calendar/generate.mjs <year> <pdf-directory> [output-file]
// The directory holds A.pdf ... H.pdf and GUF.pdf (zone G-UF). Runbook: docs/runbooks/basel-supplement.md
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBaselPdf } from './parse-basel-pdf.mjs';

export const ZONES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'GUF', 'H'];
export const SOURCE = 'https://www.bs.ch/themen/umwelt-und-bauen/abfall-und-sauberkeit/abfallabfuhr';

/** Same layout as the files in data/: one pickup per line, so changes show up cleanly in a diff. */
export function formatSupplement(file) {
  const zones = Object.entries(file.zones).map(([zone, pickups]) => {
    const lines = pickups.map((p) => `      { "date": "${p.date}", "type": "${p.type}" }`);
    return `    "${zone}": [\n${lines.join(',\n')}\n    ]`;
  });
  return `{\n  "providerId": "${file.providerId}",\n  "year": ${file.year},\n  "source": "${file.source}",\n  "zones": {\n${zones.join(',\n')}\n  }\n}\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [, , yearArg, directory, output] = process.argv;
  const year = Number(yearArg);
  if (!year || !directory) {
    console.error('usage: node tools/basel-calendar/generate.mjs <year> <pdf-directory> [output-file]');
    process.exit(2);
  }
  const zones = {};
  for (const zone of ZONES) {
    const result = parseBaselPdf(join(directory, `${zone}.pdf`), year);
    zones[zone] = result.pickups;
    const exceptions = result.exceptions.map((e) => `${e.date} ${e.name}`).join('; ');
    console.error(`${zone.padEnd(4)} ${String(result.pickups.length).padStart(3)} pickups; household days ${result.householdDays ?? 'none'}; no collection: ${exceptions || '-'}`);
    for (const warning of result.warnings) console.error(`     warning: ${warning}`);
  }
  const text = formatSupplement({ providerId: 'basel', year, source: SOURCE, zones });
  if (output) writeFileSync(output, text);
  else process.stdout.write(text);
}
