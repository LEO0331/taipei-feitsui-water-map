import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseSewerConnectionsCsv, sewerConnectionsColumns } from './convertSewerConnections';
import { acquireSewerWastewaterSource, sewerWastewaterSourceIdentities } from './sewerWastewaterSources';

export async function fetchSewerConnections(root = process.cwd(), refresh = process.argv.includes('--refresh')) {
  if (!refresh) {
    await readFile(path.join(root, 'data/raw/sewer-connections/source-metadata.json'));
    console.log('Sewer connections source retained offline; use --refresh for explicit network acquisition.');
    return;
  }
  const source = await acquireSewerWastewaterSource(root, 'sewer-connections', sewerWastewaterSourceIdentities['sewer-connections'], parseSewerConnectionsCsv, sewerConnectionsColumns);
  console.log(`Accepted sewage connections source ${source.sha256}.`);
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/fetchSewerConnections.ts')) fetchSewerConnections().catch(error => { console.error(error); process.exitCode = 1; });
