import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isWaterExpansionDataset } from '../src/utils/waterExpansion';
import type { WaterExpansionKey } from '../src/types/waterExpansion';

const keys: WaterExpansionKey[] = ['sewer-connections', 'wastewater-statistics', 'groundwater-quality', 'leakage-rates'];

/** Offline boundary check: published snapshots must still reference the exact accepted bytes. */
export async function verifyWaterExpansionSources(root = process.cwd()) {
  for (const key of keys) {
    const dataset: unknown = JSON.parse(await readFile(path.join(root, 'public/data', key, 'snapshot.json'), 'utf8'));
    if (!isWaterExpansionDataset(dataset, key)) throw new Error(`Invalid ${key} snapshot`);
    for (const source of dataset.sources) {
      if (path.basename(source.file) !== source.file || !source.file.endsWith('.csv')) throw new Error(`Unsafe source path: ${key}`);
      const bytes = await readFile(path.join(root, 'data/raw', key, source.file));
      if (createHash('sha256').update(bytes).digest('hex') !== source.sha256) throw new Error(`Source hash mismatch: ${key}/${source.file}`);
    }
    console.log(`${key}: ${dataset.records.length} indicator records; ${dataset.coverage.firstPeriod}–${dataset.coverage.lastPeriod}; ${dataset.sources.length} source hash(es) verified`);
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/verifyWaterExpansionSources.ts')) {
  verifyWaterExpansionSources().catch(error => { console.error(error); process.exitCode = 1; });
}
