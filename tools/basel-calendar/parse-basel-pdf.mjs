#!/usr/bin/env node
// Parser for the Basel-Stadt "Abfuhrplan <year>" zone PDFs (Tiefbauamt / Stadtreinigung).
// Usage: node parse-basel-pdf.mjs <zone.pdf> <year>   -> JSON {pickups:[{date,type}], warnings:[...]}
// Uses `pdftotext -raw` (xpdf, content-stream order): every month row of the grid comes out as ONE line
// "<Month> <cells...> <Month>", so rows are exact; columns are assigned from the header line's column order.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MONTHS = ['Jan.', 'Febr.', 'März', 'April', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']; // Date.getUTCDay()
const WD_ABBR = { So: 0, Mo: 1, Di: 2, Mi: 3, Do: 4, Fr: 5, Sa: 6 };
const COLUMN_TYPE = {
  Hauskehricht: null, Kleinsperrgut: null, // household is a weekday rule; Kleinsperrgut is not ours
  Papier: 'paper', Karton: 'paper', Metall: 'metal', Grobsperrgut: 'bulky',
  Unbrennbares: 'inert', 'Grüngut': 'green', 'Häckseldienst': 'chipping',
};
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const wdOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function pdfText(path) {
  return execFileSync('pdftotext', ['-raw', '-enc', 'UTF-8', path, '-'], { encoding: 'utf8', maxBuffer: 64e6 });
}

// the final dot of a day number is optional: the PDF has a typo 'Di. 13' (zone B, Jan 2026), flagged as a warning
const DATE_CELL = /^((?:(?:Mo|Di|Mi|Do|Fr|Sa|So)\.\s*)?\d{1,2}\.?(?:\s*\/\s*(?:(?:Mo|Di|Mi|Do|Fr|Sa|So)\.\s*)?\d{1,2}\.?)*)/;
const RULE_CELL = /^jeden\s+(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)\b/;
const DASH_CELL = /^[–—-](?=\s|$)/;
// "<dd>. <Name>" (holiday exception): digits+dot followed by a word that is not a weekday prefix / 'jeden'
const EXC_START = /^(\d{1,2})\.\s+(?!jeden\b|(?:Mo|Di|Mi|Do|Fr|Sa|So)\.)([A-Za-zÄÖÜäöüéè][^\d,–]*?)(?=\s*,|\s+\d|\s+[–-](?:\s|$)|\s+jeden\b|\s+(?:Mo|Di|Mi|Do|Fr|Sa|So)\.|\s*$)/;

export function parseText(text, year) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/­/g, '').trim());
  const warnings = [];
  const hIdx = lines.findIndex((l) => /^Hauskehricht\b.*\bHäckseldienst$/.test(l));
  if (hIdx < 0) throw new Error('column header line not found');
  const columns = lines[hIdx].split(/\s+/);
  for (const c of columns) if (!(c in COLUMN_TYPE)) throw new Error('unknown column ' + c);
  // Date columns = all columns after Hauskehricht+Kleinsperrgut, in header order.
  if (columns[0] !== 'Hauskehricht' || columns[1] !== 'Kleinsperrgut') throw new Error('unexpected header ' + columns);
  const cellColumns = columns.slice(2); // Papier.. or Grobsperrgut,Papier.. (G-UF)
  if (!text.includes(String(year))) warnings.push(`year ${year} not found in PDF text`);

  // household weekday rule: first "<Wd> & <Wd>" line after the header
  let householdDays = null;
  for (let i = hIdx; i < lines.length; i++) {
    const m = /^((?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag)(?: & (?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag))*)\s/.exec(lines[i] + ' ');
    if (m) {
      const names = lines[i].match(/^((?:\w+)(?: & \w+)*)/)[1].split(' & ');
      householdDays = names.map((n) => WD.indexOf(n));
      if (householdDays.some((d) => d < 0)) throw new Error('bad household rule: ' + lines[i]);
      break;
    }
    if (/^Jan\./.test(lines[i])) break;
  }
  if (!householdDays) warnings.push('no household weekday rule found (expected for zone G-UF only)');

  const rows = [];
  for (let i = hIdx; i < lines.length && rows.length < 12; i++) {
    const m = lines[i].match(/^(Jan\.|Febr\.|März|April|Mai|Juni|Juli|Aug\.|Sept\.|Okt\.|Nov\.|Dez\.)\s+(.*?)\s+\1$/);
    if (m && MONTHS[rows.length] === m[1]) rows.push({ month: rows.length + 1, body: m[2] });
  }
  if (rows.length !== 12) throw new Error(`expected 12 month rows, found ${rows.length}`);

  const out = []; // {date,type,column}
  const exceptions = []; // household exception dates
  for (const { month, body } of rows) {
    let s = body;
    // 1. leading holiday exceptions
    for (;;) {
      const m = EXC_START.exec(s);
      if (!m) break;
      exceptions.push({ date: iso(year, month, +m[1]), name: m[2].trim() });
      s = s.slice(m[0].length).replace(/^\s*,?\s*/, '');
    }
    // 2. cells
    const cells = [];
    while (s.length) {
      let m;
      if ((m = DASH_CELL.exec(s))) cells.push({ kind: 'none' });
      else if ((m = RULE_CELL.exec(s))) cells.push({ kind: 'rule', wd: WD.indexOf(m[1]) });
      else if ((m = DATE_CELL.exec(s))) {
        const items = [...m[1].matchAll(/(?:(Mo|Di|Mi|Do|Fr|Sa|So)\.\s*)?(\d{1,2})(\.?)/g)].map((x) => ({ prefix: x[1] ?? null, day: +x[2], dot: x[3] === '.' }));
        cells.push({ kind: 'dates', items });
      } else throw new Error(`cannot interpret cell text in ${MONTHS[month - 1]} row: "${s}" (row: ${body})`);
      s = s.slice(m[0].length).trim();
    }
    if (cells.length !== cellColumns.length) throw new Error(`${MONTHS[month - 1]}: ${cells.length} cells, expected ${cellColumns.length}: ${body}`);
    cells.forEach((cell, ci) => {
      const col = cellColumns[ci];
      if (cell.kind === 'none') return;
      if (cell.kind === 'rule') {
        for (let d = 1; d <= daysIn(year, month); d++) if (wdOf(year, month, d) === cell.wd) out.push({ date: iso(year, month, d), type: COLUMN_TYPE[col], column: col });
        return;
      }
      for (const it of cell.items) {
        if (!it.dot) warnings.push(`day ${it.day} in ${MONTHS[month - 1]} (${col}) has no trailing period in the PDF`);
        if (it.day < 1 || it.day > daysIn(year, month)) throw new Error(`invalid day ${it.day} in ${MONTHS[month - 1]} (${col})`);
        if (it.prefix && WD_ABBR[it.prefix] !== wdOf(year, month, it.day)) warnings.push(`weekday prefix ${it.prefix}. does not match ${iso(year, month, it.day)} (${col})`);
        out.push({ date: iso(year, month, it.day), type: COLUMN_TYPE[col], column: col });
      }
    });
  }

  // household = weekday rule minus exception dates
  const excSet = new Set(exceptions.map((e) => e.date));
  if (householdDays) {
    for (let m = 1; m <= 12; m++) for (let d = 1; d <= daysIn(year, m); d++) {
      if (householdDays.includes(wdOf(year, m, d)) && !excSet.has(iso(year, m, d))) out.push({ date: iso(year, m, d), type: 'household', column: 'Hauskehricht' });
    }
    for (const e of exceptions) if (!householdDays.includes(wdOf(year, +e.date.slice(5, 7), +e.date.slice(8)))) warnings.push(`exception ${e.date} ${e.name} is not on a household weekday (no effect)`);
  }

  // paper/carton merge + dedupe, report differences
  const byCol = (c) => new Set(out.filter((p) => p.column === c).map((p) => p.date));
  const pap = byCol('Papier'), kar = byCol('Karton');
  const diff = [...pap].filter((d) => !kar.has(d)).map((d) => `${d} only Papier`).concat([...kar].filter((d) => !pap.has(d)).map((d) => `${d} only Karton`));
  if (diff.length) warnings.push('Papier/Karton differ: ' + diff.join(', '));
  const seen = new Set();
  const pickups = [];
  for (const p of out) {
    const k = p.date + '|' + p.type;
    if (seen.has(k)) continue;
    seen.add(k);
    pickups.push({ date: p.date, type: p.type });
  }
  pickups.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.type < b.type ? -1 : a.type > b.type ? 1 : 0));
  return { pickups, exceptions, householdDays, columns, warnings, paperCartonDiffs: diff };
}

export function parseBaselPdf(path, year) {
  return parseText(pdfText(path), year);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [, , pdf, year] = process.argv;
  if (!pdf || !year) { console.error('usage: node parse-basel-pdf.mjs <zone.pdf> <year>'); process.exit(2); }
  const r = parseBaselPdf(pdf, +year);
  console.log(JSON.stringify({ pickups: r.pickups, warnings: r.warnings }, null, 1));
}
