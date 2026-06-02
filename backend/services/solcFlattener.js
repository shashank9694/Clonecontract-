const path = require('path');
const fs   = require('fs');

const SEARCH_ROOTS = [
  path.join(__dirname, '..', 'node_modules'),
  path.join(__dirname, '..', '..', 'node_modules'),
  path.join(__dirname, '..', '..', 'hardhat', 'node_modules'),
  path.join(__dirname, '..', '..', 'frontend', 'node_modules'),
];

const IMPORT_RE = /^\s*import\s+(?:[^"']*\s+from\s+)?["']([^"']+)["'][^;]*;/gm;
const SPDX_RE   = /^\s*\/\/\s*SPDX-License-Identifier:.*/gm;
const PRAGMA_RE  = /^\s*pragma\s+solidity\s+[^;]+;/gm;

/** Resolve an import path to an absolute filesystem path. */
function resolveFilePath(importPath, importingFilePath) {
  if (importPath.startsWith('.')) {
    // Relative import — resolve relative to the importing file's directory
    const base = importingFilePath ? path.dirname(importingFilePath) : process.cwd();
    const candidate = path.resolve(base, importPath);
    return fs.existsSync(candidate) ? candidate : null;
  }

  // Absolute import (e.g. @openzeppelin/...)
  for (const root of SEARCH_ROOTS) {
    const candidate = path.join(root, importPath);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Recursively collect all files in topological order (dependencies before dependents).
 * Deduplication is by resolved absolute filesystem path.
 *
 * @param {string} source       - Solidity source content
 * @param {string|null} filePath - Absolute path of this file (null for the entry contract)
 * @param {Set<string>} visited  - Already-collected absolute paths
 * @param {Array} order          - Output array in dependency order
 */
function collectInOrder(source, filePath, visited = new Set(), order = []) {
  let match;
  IMPORT_RE.lastIndex = 0;
  const imports = [];
  while ((match = IMPORT_RE.exec(source)) !== null) {
    imports.push(match[1]);
  }

  for (const importPath of imports) {
    const resolved = resolveFilePath(importPath, filePath);
    if (!resolved) continue;
    if (visited.has(resolved)) continue;
    visited.add(resolved);

    const content = fs.readFileSync(resolved, 'utf8');
    // Recurse — collect all of this file's dependencies first
    collectInOrder(content, resolved, visited, order);
    order.push({ importPath, resolvedPath: resolved, content });
  }

  return order;
}

/** Strip SPDX, pragma, and import lines from a source body. */
function stripDirectives(content) {
  return content
    .replace(SPDX_RE,   '')
    .replace(PRAGMA_RE, '')
    .replace(IMPORT_RE, '')
    .trim();
}

/**
 * Flatten a Solidity contract into a single self-contained file.
 * All imports are resolved and inlined — no external dependencies.
 */
function flatten(entrySource) {
  // The entry file has no filesystem path; pass null so relative imports inside
  // the entry contract (rare) still resolve via SEARCH_ROOTS if they start with @.
  const deps = collectInOrder(entrySource, null);

  const spdx   = '// SPDX-License-Identifier: MIT';
  const pragma = (entrySource.match(PRAGMA_RE) || ['pragma solidity ^0.8.24;'])[0].trim();

  const parts = [spdx, '', pragma, ''];

  for (const { importPath, content } of deps) {
    const body = stripDirectives(content);
    if (!body) continue;
    parts.push(`// ── ${importPath} ──`);
    parts.push(body);
    parts.push('');
  }

  const entryBody = stripDirectives(entrySource);
  parts.push('// ── Contract.sol ──');
  parts.push(entryBody);

  return parts.join('\n');
}

module.exports = { flatten };
