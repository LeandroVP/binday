// Parses every ```mermaid block in the Markdown docs with Mermaid's own parser,
// so a diagram that GitHub would fail to render fails CI instead.
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dom = new JSDOM('<!DOCTYPE html><body></body>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
globalThis.DOMParser = dom.window.DOMParser;
globalThis.Element = dom.window.Element;

const { default: mermaid } = await import('mermaid');

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.md')) files.push(path);
  }
};
walk('docs');
files.push('README.md');

let checked = 0;
let failed = 0;
for (const file of [...new Set(files)]) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/```mermaid\n([\s\S]*?)```/g)) {
    checked++;
    try {
      await mermaid.parse(match[1]);
    } catch (error) {
      failed++;
      console.error(`FAIL ${file}: ${match[1].split('\n')[0]}\n  ${String(error.message ?? error).split('\n').slice(0, 3).join('\n  ')}`);
    }
  }
}
console.log(`${checked} diagrams checked, ${failed} failed`);
process.exit(failed ? 1 : 0);
