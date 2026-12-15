#!/usr/bin/env node
// Proves the parser on a year whose dates are already in Basel's open data: parses that year's PDFs and
// compares every date, per zone and waste type, with the open data (dataset 100096).
// Usage: node tools/basel-calendar/verify.mjs <year> <pdf-directory>      Exit code 1 on any difference.
import { join } from 'node:path';
import { parseBaselPdf } from './parse-basel-pdf.mjs';

const ART = {
  Kehrichtabfuhr: 'household',
  Papierabfuhr: 'paper',
  Grünabfuhr: 'green',
  Metallabfuhr: 'metal',
  Grobsperrgut: 'bulky',
  Unbrennbares: 'inert',
  Häckseldienst: 'chipping',
};
const ZONES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'GUF', 'H'];

const [, , yearArg, directory] = process.argv;
const year = Number(yearArg);
if (!year || !directory) {
  console.error('usage: node tools/basel-calendar/verify.mjs <year> <pdf-directory>');
  process.exit(2);
}

const where = encodeURIComponent(`termin>=date'${year}-01-01' and termin<=date'${year}-12-31'`);
const url = `https://data.bs.ch/api/explore/v2.1/catalog/datasets/100096/exports/json?select=${encodeURIComponent('termin,art,zone')}&where=${where}`;
const response = await fetch(url);
if (!response.ok) throw new Error(`Open data answered HTTP ${response.status}`);
const rows = await response.json();
if (rows.length === 0) {
  console.error(`The open data has no dates for ${year} yet, so there is nothing to compare with.`);
  process.exit(2);
}

const truth = new Map();
for (const row of rows) {
  const type = ART[row.art];
  if (!type) throw new Error(`Unknown waste label in the open data: ${row.art}`);
  if (!truth.has(row.zone)) truth.set(row.zone, new Set());
  truth.get(row.zone).add(`${row.termin}|${type}`);
}

let exact = true;
for (const zone of ZONES) {
  const parsed = new Set(parseBaselPdf(join(directory, `${zone}.pdf`), year).pickups.map((p) => `${p.date}|${p.type}`));
  const expected = truth.get(zone) ?? new Set();
  const onlyPdf = [...parsed].filter((x) => !expected.has(x));
  const onlyData = [...expected].filter((x) => !parsed.has(x));
  console.log(`${zone.padEnd(4)} PDF ${String(parsed.size).padStart(3)} | open data ${String(expected.size).padStart(3)} | ${onlyPdf.length + onlyData.length === 0 ? 'identical' : 'DIFFERENT'}`);
  for (const x of onlyPdf) console.log(`     only in the PDF: ${x}`);
  for (const x of onlyData) console.log(`     only in the open data: ${x}`);
  if (onlyPdf.length + onlyData.length > 0) exact = false;
}
console.log(exact ? `\nAll zones identical: the parser reproduces ${year} exactly.` : '\nDIFFERENCES FOUND: do not use the parser output before they are understood.');
process.exit(exact ? 0 : 1);
