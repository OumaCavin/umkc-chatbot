/**
 * Parses every Mermaid file in the repository with the Mermaid parser.
 *
 * The check is optional: it needs the mermaid and jsdom packages, which are
 * development dependencies of the repository. Install them with
 *
 *   npm install
 *
 * and run the check with
 *
 *   node scripts/validate_mermaid.mjs
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

import { readFileSync, readdirSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let JSDOM;
try {
  ({ JSDOM } = await import('jsdom'));
} catch (error) {
  console.log('  SKIP  Mermaid parser check, run npm install to enable it');
  process.exit(0);
}

// The DOM has to exist before Mermaid is loaded, because the Mermaid parser
// sanitises the diagram labels with DOMPurify, which needs a window.
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
Object.defineProperty(global, 'navigator', {
  value: dom.window.navigator,
  configurable: true,
  writable: true
});
global.Element = dom.window.Element;
global.SVGElement = dom.window.SVGElement;
global.Node = dom.window.Node;
global.getComputedStyle = dom.window.getComputedStyle;
global.requestAnimationFrame = (callback) => setTimeout(callback, 0);

let mermaid;
try {
  mermaid = (await import('mermaid')).default;
} catch (error) {
  console.log('  SKIP  Mermaid parser check, run npm install to enable it');
  process.exit(0);
}

mermaid.initialize({ startOnLoad: false, securityLevel: 'loose' });

const diagramDirectory = join(repoRoot, 'docs', 'architecture');
const readme = readFileSync(join(repoRoot, 'README.md'), 'utf8');

const sources = readdirSync(diagramDirectory)
  .filter((name) => name.endsWith('.mmd'))
  .sort()
  .map((name) => ({
    name: 'docs/architecture/' + name,
    source: readFileSync(join(diagramDirectory, name), 'utf8')
  }));

const readmeBlocks = [...readme.matchAll(/```mermaid\n([\s\S]*?)```/g)].map((match, index) => ({
  name: 'README.md block ' + (index + 1),
  source: match[1]
}));

let failures = 0;
for (const item of sources.concat(readmeBlocks)) {
  try {
    await mermaid.parse(item.source);
    console.log('  PASS  ' + item.name + ' parses as Mermaid');
  } catch (error) {
    failures += 1;
    console.log('  FAIL  ' + item.name + ' :: ' + String(error.message).split('\n')[0]);
  }
}

console.log('  ' + (sources.length + readmeBlocks.length) + ' diagrams checked, ' + failures + ' failed');
process.exit(failures === 0 ? 0 : 1);
