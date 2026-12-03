import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseWastewaterStatisticsCsv, wastewaterStatisticsColumns } from './convertWastewaterStatistics';
import { acquireSewerWastewaterSource, sewerWastewaterSourceIdentities } from './sewerWastewaterSources';

export async function fetchWastewaterStatistics(root = process.cwd(), refresh = process.argv.includes('--refresh')) {
  if (!refresh) {
    await readFile(path.join(root, 'data/raw/wastewater-statistics/source-metadata.json'));
    console.log('Wastewater statistics source retained offline; use --refresh for explicit network acquisition.');
    return;
  }
  const source = await acquireSewerWastewaterSource(root, 'wastewater-statistics', sewerWastewaterSourceIdentities['wastewater-statistics'], parseWastewaterStatisticsCsv, wastewaterStatisticsColumns);
  console.log(`Accepted wastewater statistics source ${source.sha256}.`);
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/fetchWastewaterStatistics.ts')) fetchWastewaterStatistics().catch(error => { console.error(error); process.exitCode = 1; });
