import fs from 'fs';
import path from 'path';
import { DATA_DIR } from './config.js';

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

// Only a missing file falls back to the default. A damaged one must stop the caller,
// otherwise the next save would overwrite the real data with an empty store.
export function readJson(file, def = null) {
  if (!file || !fs.existsSync(file)) return def;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    console.error(`[store] Damaged data file, restore it from a backup: ${file}`, error.message);
    throw new Error(`Cannot read data file: ${file}`, { cause: error });
  }
}

export function writeJson(file, value) {
  if (!file) return;
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

export function pathExists(file) {
  return Boolean(file && fs.existsSync(file));
}

export function ensureDataDirs() {
  ensureDir(DATA_DIR);
  ensureDir(path.join(DATA_DIR, '..', 'uploads'));
}
