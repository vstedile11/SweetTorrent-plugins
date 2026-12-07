#!/usr/bin/env node
// Gera o index.json que o SweetTorrent lê como catálogo da loja.
// Rode depois de adicionar/alterar um plugin: `node scripts/build-index.mjs`.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pluginsDir = join(root, 'plugins');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

const plugins = [];
const seen = new Set();

for (const entry of readdirSync(pluginsDir, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name.startsWith('.')) continue;

  const base = join(pluginsDir, entry.name);
  const manifestPath = join(base, 'plugin.json');

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(`${entry.name}: plugin.json inválido — ${error.message}`);
  }

  if (manifest.id !== entry.name) {
    throw new Error(
      `${entry.name}: o "id" do manifesto (${manifest.id}) precisa ser igual ao nome da pasta`,
    );
  }
  if (!manifest.version || typeof manifest.version !== 'string') {
    throw new Error(`${entry.name}: "version" é obrigatório no manifesto`);
  }
  if (seen.has(manifest.id)) {
    throw new Error(`${entry.name}: id duplicado`);
  }
  seen.add(manifest.id);

  const files = walk(base)
    .map((file) => relative(base, file).split(sep).join('/'))
    .sort();

  if (!files.includes('plugin.json')) {
    throw new Error(`${entry.name}: plugin.json não encontrado`);
  }

  plugins.push({
    id: manifest.id,
    name: manifest.name || manifest.id,
    version: manifest.version,
    description: manifest.description || '',
    author: manifest.author || '',
    permissions: Array.isArray(manifest.permissions) ? manifest.permissions : [],
    dir: `plugins/${manifest.id}`,
    files,
  });
}

plugins.sort((a, b) => a.id.localeCompare(b.id));

const index = {
  schema: 1,
  generated: new Date().toISOString(),
  plugins,
};

writeFileSync(join(root, 'index.json'), JSON.stringify(index, null, 2) + '\n');

const fileCount = plugins.reduce((total, plugin) => total + plugin.files.length, 0);
console.log(`index.json: ${plugins.length} plugin(s), ${fileCount} arquivo(s)`);
