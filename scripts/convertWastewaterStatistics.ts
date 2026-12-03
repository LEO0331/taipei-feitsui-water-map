import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { WaterExpansionDataset, WaterExpansionMetric, WaterExpansionRecord, WaterExpansionSource } from '../src/types/waterExpansion';
import { preparednessCsv } from './buildPreparednessDecisionSnapshot';
import { replaceFile } from './manualCsvRefresh';
import { readSewerWastewaterSource, sewerWastewaterSourceIdentities, sourceMonth, sourceNumber } from './sewerWastewaterSources';

export const wastewaterStatisticsDatasetId = sewerWastewaterSourceIdentities['wastewater-statistics'].datasetId;
const columns: Array<[string, WaterExpansionMetric]> = [
  ['污水下水道門牌戶數接管普及率[%]', { id: 'connectionRate', label: { zh: '門牌戶數接管普及率', en: 'Household sewer connection rate' }, unit: '%' }],
  ['污水處理率[%]', { id: 'treatmentRate', label: { zh: '污水處理率', en: 'Wastewater treatment rate' }, unit: '%' }],
  ['生化需氧量/基隆河[毫克/公升]', { id: 'bodKeelung', label: { zh: '基隆河生化需氧量', en: 'Keelung River BOD' }, unit: 'mg/L' }],
  ['生化需氧量/新店溪[毫克/公升]', { id: 'bodXindian', label: { zh: '新店溪生化需氧量', en: 'Xindian River BOD' }, unit: 'mg/L' }],
  ['生化需氧量/淡水河[毫克/公升]', { id: 'bodTamsui', label: { zh: '淡水河生化需氧量', en: 'Tamsui River BOD' }, unit: 'mg/L' }],
];
export const wastewaterStatisticsColumns = ['統計期', ...columns.map(([column]) => column)];

export function parseWastewaterStatisticsCsv(text: string, sourceFile = 'source.csv'): WaterExpansionRecord[] {
  const rows = preparednessCsv(text);
  if (!rows.length || wastewaterStatisticsColumns.some(column => !(column in rows[0]))) throw new Error('Wastewater statistics CSV schema mismatch');
  const records: WaterExpansionRecord[] = [], periods = new Set<string>();
  rows.forEach((row, index) => {
    const period = sourceMonth(row['統計期']);
    if (periods.has(period)) throw new Error('Duplicate wastewater source month');
    periods.add(period);
    for (const [column, metric] of columns) {
      const number = sourceNumber(row[column]);
      if (number.value !== null && number.value < 0) throw new Error('Negative wastewater source quantity');
      records.push({ id: `${period}:${metric.id}`, period, area: '臺北市', metric: metric.id, ...number, sourceFile, sourceRow: index + 2 });
    }
  });
  if (!records.some(record => record.qualifier === 'exact')) throw new Error('No usable wastewater measurements');
  return records.sort((a, b) => a.period.localeCompare(b.period) || a.metric.localeCompare(b.metric));
}

export function buildWastewaterStatisticsDataset(text: string, source: WaterExpansionSource): WaterExpansionDataset {
  const records = parseWastewaterStatisticsCsv(text, source.file);
  const periods = [...new Set(records.map(row => row.period))].sort();
  const issues: string[] = [];
  const zeros = records.filter(row => row.metric === 'connectionRate' && row.qualifier === 'exact' && row.value === 0).length;
  if (zeros) issues.push(`${zeros} historical connection-rate cells are literal source zeros; their reporting meaning is not independently verified and they are not recoded as missing.`);
  const above100 = records.filter(row => row.metric === 'treatmentRate' && row.qualifier === 'exact' && row.value! > 100).length;
  if (above100) issues.push(`${above100} published treatment-rate cells exceed 100%; source values are retained without capping or inferring denominator consistency.`);
  const unparsed = records.filter(row => row.qualifier === 'unparsed').length;
  if (unparsed) issues.push(`${unparsed} source quantities could not be parsed and remain raw text.`);
  return {
    schemaVersion: '1.0.0', key: 'wastewater-statistics',
    title: { zh: '污水處理與河川月統計', en: 'Wastewater & River Monthly Statistics' },
    description: { zh: '環境保護月統計中的污水接管、處理率及三條河川生化需氧量；不納入空氣指標。', en: 'Water indicators from monthly environmental statistics: sewer connections, treatment rates and BOD for three rivers.' },
    notice: { zh: '保留來源公布的零值及超過100%的處理率，不自行更改或推論分母一致性；早期接管率零值的統計意義尚未獨立查證。河川月統計與既有河川監測資料可能重疊，不作獨立採樣、因果效果或法遵判定。這是城市統計，不是個別住址服務或即時水質資訊。', en: 'Published zeros and treatment rates above 100% are retained without reinterpretation or assumed denominator consistency; the reporting meaning of early zero connection rates is unverified. River aggregates may overlap existing monitoring and are not independent samples, causal effects or compliance determinations. City statistics do not establish address-level service or live water quality.' },
    publisher: '臺北市政府主計處', sources: [source], metrics: columns.map(([, metric]) => metric), records,
    coverage: { firstPeriod: periods[0], lastPeriod: periods.at(-1)! }, issues,
  };
}

export async function convertWastewaterStatistics(root = process.cwd()) {
  const { source, text } = await readSewerWastewaterSource(root, 'wastewater-statistics', wastewaterStatisticsDatasetId);
  const snapshot = buildWastewaterStatisticsDataset(text, source);
  const directory = path.join(root, 'public/data/wastewater-statistics');
  await mkdir(directory, { recursive: true });
  await replaceFile(path.join(directory, 'snapshot.json'), `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`Converted ${snapshot.records.length} wastewater/river monthly values (${snapshot.coverage.firstPeriod} to ${snapshot.coverage.lastPeriod}).`);
  return snapshot;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/convertWastewaterStatistics.ts')) convertWastewaterStatistics().catch(error => { console.error(error); process.exitCode = 1; });
