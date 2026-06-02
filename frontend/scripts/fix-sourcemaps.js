// Patches corrupt/empty source map files that cause Vite build errors.
// Runs automatically after every `npm install` via the postinstall hook.
import { readdirSync, statSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const VALID_SOURCEMAP = '{"version":3,"sources":[],"names":[],"mappings":""}';
const NODE_MODULES    = new URL('../node_modules', import.meta.url).pathname;

let patched = 0;

function walkAndFix(dir) {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }

  for (const entry of entries) {
    if (entry === '.cache' || entry === '.yarn') continue;
    const full = join(dir, entry);

    try {
      const stat = statSync(full);
      if (stat.isDirectory()) {
        walkAndFix(full);
      } else if (entry.endsWith('.map') && stat.size < 10) {
        // Empty or near-empty map — replace with valid stub
        writeFileSync(full, VALID_SOURCEMAP);
        console.log(`Fixed corrupt source map: ${full.replace(NODE_MODULES, 'node_modules')}`);
        patched++;
      } else if (entry.endsWith('.map')) {
        // Try to parse — if invalid JSON, patch it
        try {
          JSON.parse(readFileSync(full, 'utf8'));
        } catch {
          writeFileSync(full, VALID_SOURCEMAP);
          console.log(`Fixed invalid source map: ${full.replace(NODE_MODULES, 'node_modules')}`);
          patched++;
        }
      }
    } catch { /* skip files we can't access */ }
  }
}

walkAndFix(NODE_MODULES);
console.log(`Source map fix complete — ${patched} file(s) patched.`);
