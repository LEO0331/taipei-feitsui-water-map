import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { WaterExpansionDataset, WaterExpansionRecord, WaterExpansionSource } from '../src/types/waterExpansion';
import { replaceFile } from './manualCsvRefresh';
import { readAcceptedSources, sourceCsv, sourceQuantity, type AuditedSource } from './groundwaterSources';

export const leakageSources: AuditedSource[] = [{ datasetId: '3712cb95-492a-480f-83b6-02e30f318868', title: '臺北自來水事業處歷年漏水率統計表', resourceId: '4cc825c3-1a56-419a-89e2-cac3d25593c2', file: 'leakage-rates.csv', publishedAt: '2026-09-02' }];

export function parseLeakageRates(bytes: Uint8Array, source: Pick<WaterExpansionSource, 'file'>): WaterExpansionRecord[] {
  const rows = sourceCsv(bytes);
  if (!rows.length || ['項次', '機關名稱', '年度', '漏水率', '備註'].some(column => !Object.hasOwn(rows[0], column))) throw new Error('Unexpected leakage-rate CSV schema');
  const seen = new Set<string>();
  const records = rows.map((row, index): WaterExpansionRecord => {
    const year = /^\d{2,3}$/.test(row['年度']) ? Number(row['年度']) + 1911 : NaN;
    const quantity = sourceQuantity(row['漏水率']);
    if (!Number.isInteger(year) || year < 1900 || year > 2100 || !row['機關名稱'] || quantity.qualifier === 'unparsed' || (quantity.value !== null && (quantity.value < 0 || quantity.value > 100))) throw new Error(`Invalid leakage-rate row ${index + 2}`);
    const id = `${year}:${row['機關名稱']}:leakage-rate`;
    if (seen.has(id)) throw new Error('Duplicate annual leakage rate'); seen.add(id);
    return { id, period: String(year), area: row['機關名稱'], metric: 'leakage-rate', ...quantity, sourceFile: source.file, sourceRow: index + 2 };
  });
  if (!records.some(record => record.qualifier === 'exact')) throw new Error('Leakage CSV contains no observations');
  return records;
}

export async function convertLeakageRates(root = process.cwd(), publish = true): Promise<WaterExpansionDataset> {
  const accepted = await readAcceptedSources(root, 'leakage-rates', leakageSources);
  const records = accepted.flatMap(({ bytes, source }) => parseLeakageRates(bytes, source)).sort((a, b) => a.period.localeCompare(b.period));
  const observed = records.filter(record => record.qualifier !== 'missing').map(record => record.period).sort();
  const dataset: WaterExpansionDataset = {
    schemaVersion: '1.0.0', key: 'leakage-rates',
    title: { zh: '臺北自來水事業處歷年漏水率', en: 'Taipei Water Official Leakage Rates' },
    description: { zh: '呈現臺北自來水事業處公布之年度漏水率，依原始年度與百分比保留。', en: 'Explore the annual leakage percentages published by Taipei Water Department, retaining the original year and rate.' },
    notice: { zh: '本表為供水事業年度統計，涵蓋北水處服務區域，不是各行政區漏水估計、漏點位置或即時故障通報。官方漏水率與業務關鍵數據中配水量減計費水量的近似差額定義不同，不能互換或解釋為已驗證的節水成效。', en: 'Annual utility statistics cover Taipei Water’s service area, not district leakage estimates, leak locations or live faults. Official leakage rates differ in definition from the approximate distributed-minus-billed volume in business KPIs; the measures are not interchangeable and do not establish intervention effects.' },
    publisher: '臺北自來水事業處', sources: accepted.map(item => item.source),
    metrics: [{ id: 'leakage-rate', label: { zh: '官方漏水率', en: 'Official leakage rate' }, unit: '%' }], records,
    coverage: { firstPeriod: observed[0], lastPeriod: observed.at(-1)! },
    issues: ['Actual accepted CSV includes ROC 114 / 2025; catalogue coverage metadata previously ended at 2024. Coverage here is derived from source rows.'],
  };
  if (publish) {
    const output = path.join(root, 'public/data/leakage-rates'); await mkdir(output, { recursive: true });
    await replaceFile(path.join(output, 'snapshot.json'), `${JSON.stringify(dataset, null, 2)}\n`);
  }
  console.log(`Converted leakage: ${records.length} annual records; observed ${dataset.coverage.firstPeriod}–${dataset.coverage.lastPeriod}.`);
  return dataset;
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('/convertLeakageRates.ts')) convertLeakageRates().catch(error => { console.error(error); process.exitCode = 1; });
