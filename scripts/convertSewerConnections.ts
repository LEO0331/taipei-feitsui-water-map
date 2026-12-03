import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { WaterExpansionDataset, WaterExpansionMetric, WaterExpansionRecord, WaterExpansionSource } from '../src/types/waterExpansion';
import { preparednessCsv } from './buildPreparednessDecisionSnapshot';
import { replaceFile } from './manualCsvRefresh';
import { readSewerWastewaterSource, sewerWastewaterSourceIdentities, sourceMonth, sourceNumber } from './sewerWastewaterSources';

export const sewerConnectionsDatasetId = sewerWastewaterSourceIdentities['sewer-connections'].datasetId;
export const sewerConnectionsColumns = ['年月', '行政區', '公共污水下水道門牌用戶接管戶數', '建築物自設專用污水下水道設置戶數', '建築物自設污水處理設施設置戶數', '合計', '臺北市轄區內門牌總戶數', '門牌戶數接管普及率百分比'];
const columns: Array<[string, WaterExpansionMetric]> = [
  ['門牌戶數接管普及率百分比', { id: 'connectionRate', label: { zh: '公布門牌戶數接管普及率', en: 'Published household sewer connection rate' }, unit: '%' }],
  ['公共污水下水道門牌用戶接管戶數', { id: 'publicConnections', label: { zh: '公共污水下水道接管戶數', en: 'Public sewer connected households' }, unit: 'households' }],
  ['建築物自設專用污水下水道設置戶數', { id: 'privateSewerConnections', label: { zh: '自設專用污水下水道戶數', en: 'Private sewer households' }, unit: 'households' }],
  ['建築物自設污水處理設施設置戶數', { id: 'onsiteTreatmentHouseholds', label: { zh: '自設污水處理設施戶數', en: 'Onsite wastewater treatment households' }, unit: 'households' }],
  ['合計', { id: 'totalConnections', label: { zh: '來源公布三類戶數合計', en: 'Published combined category households' }, unit: 'households' }],
  ['臺北市轄區內門牌總戶數', { id: 'totalHouseholds', label: { zh: '轄區門牌總戶數', en: 'Registered households in area' }, unit: 'households' }],
];

export function parseSewerConnectionsCsv(text: string, sourceFile = 'source.csv'): WaterExpansionRecord[] {
  const rows = preparednessCsv(text);
  if (!rows.length || sewerConnectionsColumns.some(column => !(column in rows[0]))) throw new Error('Sewer connections CSV schema mismatch');
  const records: WaterExpansionRecord[] = [], identities = new Set<string>();
  rows.forEach((row, index) => {
    const period = sourceMonth(row['年月']), area = row['行政區'];
    if (!area || !/^(總計|臺北市|台北市|[\u4e00-\u9fff]+區)$/.test(area)) throw new Error('Invalid sewer source area');
    const identity = `${period}:${area}`;
    if (identities.has(identity)) throw new Error('Duplicate sewer source period/area');
    identities.add(identity);
    for (const [column, metric] of columns) {
      const number = sourceNumber(row[column]);
      if (number.value !== null && (number.value < 0 || (metric.unit === '%' && number.value > 100))) throw new Error('Invalid sewer source quantity');
      records.push({ id: `${identity}:${metric.id}`, period, area, metric: metric.id, ...number, sourceFile, sourceRow: index + 2 });
    }
  });
  if (!records.some(record => record.qualifier === 'exact')) throw new Error('No usable sewer measurements');
  return records;
}

export function buildSewerConnectionsDataset(text: string, source: WaterExpansionSource): WaterExpansionDataset {
  const records = parseSewerConnectionsCsv(text, source.file);
  const periods = [...new Set(records.map(row => row.period))].sort();
  const issues = ['The current source contains a single monthly edition; catalogue coverage dates do not establish downloadable district history.'];
  const unparsed = records.filter(row => row.qualifier === 'unparsed').length;
  if (unparsed) issues.push(`${unparsed} source quantities could not be parsed and remain raw text.`);
  return {
    schemaVersion: '1.0.0', key: 'sewer-connections',
    title: { zh: '污水下水道用戶接管概況', en: 'Household Sewer Connections' },
    description: { zh: '依行政區檢視官方每月公布的污水下水道接管戶數與普及率。', en: 'Explore officially published monthly household sewer connection counts and rates by district.' },
    notice: { zh: '總計列與各行政區列分開比較，勿重複加總。公布接管普及率保留來源數值，不以三類戶數合計重新計算；三類戶數定義不同。目前僅有一個月份快照，不代表歷史趨勢、個別地址服務狀態或即時處理能力。', en: 'Compare the city total separately from districts; do not add both. The published connection rate is retained rather than recalculated from the combined household categories, which have different definitions. This is one monthly snapshot, not a historical trend, individual-address service status or live treatment capacity.' },
    publisher: '臺北市政府工務局衛生下水道工程處', sources: [source], metrics: columns.map(([, metric]) => metric), records,
    coverage: { firstPeriod: periods[0], lastPeriod: periods.at(-1)! }, issues,
  };
}

export async function convertSewerConnections(root = process.cwd()) {
  const { source, text } = await readSewerWastewaterSource(root, 'sewer-connections', sewerConnectionsDatasetId);
  const snapshot = buildSewerConnectionsDataset(text, source);
  const directory = path.join(root, 'public/data/sewer-connections');
  await mkdir(directory, { recursive: true });
  await replaceFile(path.join(directory, 'snapshot.json'), `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`Converted ${snapshot.records.length} sewer connection values (${snapshot.coverage.firstPeriod} to ${snapshot.coverage.lastPeriod}).`);
  return snapshot;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/convertSewerConnections.ts')) convertSewerConnections().catch(error => { console.error(error); process.exitCode = 1; });
