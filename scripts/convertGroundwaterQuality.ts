import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { WaterExpansionDataset, WaterExpansionMetric, WaterExpansionRecord, WaterExpansionSource } from '../src/types/waterExpansion';
import { replaceFile } from './manualCsvRefresh';
import { readAcceptedSources, sourceCsv, sourceQuantity, type AuditedSource } from './groundwaterSources';

export const groundwaterSources: AuditedSource[] = [
  { datasetId: '39a1870f-5bd3-49e7-8058-19742b0a5aaa', title: '112年臺北市地下水質檢測結果', resourceId: 'abe46f6c-7958-44be-8906-8d8ce8709d04', file: 'groundwater-2023.csv', publishedAt: '2024-10-17' },
  { datasetId: '39a1870f-5bd3-49e7-8058-19742b0a5aaa', title: '113年臺北市地下水質檢測結果', resourceId: '0203367c-30c0-404d-8e0f-555080e93e57', file: 'groundwater-2024.csv', publishedAt: '2024-12-05' },
  { datasetId: '39a1870f-5bd3-49e7-8058-19742b0a5aaa', title: '114年地下水質監測結果', resourceId: '4f58b0b8-0e77-460f-acd1-da008e08aa8a', file: 'groundwater-2025.csv', publishedAt: '2025-12-19' },
  { datasetId: '39a1870f-5bd3-49e7-8058-19742b0a5aaa', title: '115年臺北市地下水質檢測結果', resourceId: '5fdf0ed2-865a-4492-8676-17c2fec5f119', file: 'groundwater-2026.csv', publishedAt: '2026-10-16' },
];

const indicatorDefinitions = [
  ['temperature', '水溫數值（℃）', '水溫', 'Water temperature', '°C'],
  ['ph', 'pH數值', '酸鹼值', 'pH', ''],
  ['conductivity', '導電度數值（umho/cm）', '導電度', 'Conductivity', 'µmho/cm'],
  ['ammonia', '氨氮數值（mg/l）', '氨氮', 'Ammonia nitrogen', 'mg/L'],
  ['chloride', '氯鹽數值（mg/l）', '氯鹽', 'Chloride', 'mg/L'],
  ['sulfate', '硫酸鹽數值（mg/l）', '硫酸鹽', 'Sulfate', 'mg/L'],
  ['nitrate', '硝酸鹽氮數值（mg/l）', '硝酸鹽氮', 'Nitrate nitrogen', 'mg/L'],
  ['dissolved-solids', '總溶解固體數值（mg/l）', '總溶解固體', 'Total dissolved solids', 'mg/L'],
  ['hardness', '總硬度數值（mg/l）', '總硬度', 'Total hardness', 'mg/L'],
  ['cadmium', '鎘數值（ug/l）', '鎘', 'Cadmium', 'µg/L'],
  ['copper', '銅數值（ug/l）', '銅', 'Copper', 'µg/L'],
  ['mercury', '汞數值（ug/l）', '汞', 'Mercury', 'µg/L'],
  ['lead', '鉛數值（ug/l）', '鉛', 'Lead', 'µg/L'],
  ['zinc', '鋅數值（ug/l）', '鋅', 'Zinc', 'µg/L'],
  ['arsenic', '砷數值（ug/l）', '砷', 'Arsenic', 'µg/L'],
  ['coliform', '大腸桿菌群數值（CFU/100 ml）', '大腸桿菌群', 'Coliform bacteria', 'CFU/100 mL'],
] as const;
export const groundwaterMetrics: WaterExpansionMetric[] = indicatorDefinitions.map(([id, , zh, en, unit]) => ({ id, label: { zh, en }, unit }));

export function parseGroundwaterQuality(bytes: Uint8Array, source: Pick<WaterExpansionSource, 'file' | 'title'>): WaterExpansionRecord[] {
  const rows = sourceCsv(bytes);
  const match = source.title.match(/^(\d{3})年/);
  const year = match ? Number(match[1]) + 1911 : NaN;
  const columns = ['季別', '序號', '井址', ...indicatorDefinitions.map(item => item[1])];
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !rows.length || columns.some(column => !Object.hasOwn(rows[0], column))) throw new Error('Unexpected groundwater CSV schema/year');
  const seen = new Set<string>();
  const records: WaterExpansionRecord[] = [];
  for (const [index, row] of rows.entries()) {
    if (!/^[1-4]$/.test(row['季別']) || !row['井址'] || !/^\d+$/.test(row['序號'])) throw new Error(`Invalid groundwater period/site at row ${index + 2}`);
    const period = `${year}-Q${row['季別']}`;
    const key = `${period}:${row['井址']}`;
    if (seen.has(key)) throw new Error('Duplicate groundwater well-quarter');
    seen.add(key);
    for (const [metric, column] of indicatorDefinitions) {
      const quantity = sourceQuantity(row[column]);
      if (quantity.qualifier === 'unparsed' || (quantity.value !== null && quantity.value < 0) || (metric === 'ph' && quantity.value !== null && quantity.value > 14)) throw new Error(`Invalid groundwater measurement at row ${index + 2}: ${column}`);
      records.push({ id: `${key}:${metric}`, period, area: row['井址'], metric, ...quantity, sourceFile: source.file, sourceRow: index + 2 });
    }
  }
  if (!records.some(record => record.qualifier === 'exact')) throw new Error('Groundwater CSV contains no observations');
  return records;
}

export async function convertGroundwaterQuality(root = process.cwd(), publish = true): Promise<WaterExpansionDataset> {
  const accepted = await readAcceptedSources(root, 'groundwater-quality', groundwaterSources);
  const records = accepted.flatMap(({ bytes, source }) => parseGroundwaterQuality(bytes, source)).sort((a, b) => a.period.localeCompare(b.period) || a.area.localeCompare(b.area) || a.metric.localeCompare(b.metric));
  const observed = records.filter(record => record.qualifier !== 'missing').map(record => record.period).sort();
  const blank = new Set(records.filter(record => record.qualifier === 'missing').map(record => `${record.period}|${record.area}`));
  const dataset: WaterExpansionDataset = {
    schemaVersion: '1.0.0', key: 'groundwater-quality',
    title: { zh: '臺北市地下水質監測', en: 'Taipei Groundwater Quality Monitoring' },
    description: { zh: '依官方年度版與季別比較地下水監測井之水質指標，保留原始數值與檢測限定詞。', en: 'Explore quarterly groundwater indicators by source well label and annual edition, retaining source values and detection qualifiers.' },
    notice: { zh: '季別不代表採樣日期；井址沿用官方原文，未驗證跨年實體連續性或座標，不顯示地圖。ND、低於偵測極限與空白值均不代入零或折算平均；空白季別為未公布量測，並非水質良好。本資料不判定飲用安全或污染來源。', en: 'Quarters are not sampling dates. Official well labels are retained without verified physical continuity across years or coordinates; no map markers are inferred. ND, censored and blank values are not zero or averaged. Blank quarters have unpublished measurements, not good-quality findings. This dataset does not determine drinking-water safety or pollution sources.' },
    publisher: '臺北市政府環境保護局', sources: accepted.map(item => item.source), metrics: groundwaterMetrics, records,
    coverage: { firstPeriod: observed[0], lastPeriod: observed.at(-1)! },
    issues: [`${blank.size} published well-quarter rows contain missing indicator cells; blank quarters are retained and excluded from observed coverage.`, 'Four distinct source well labels occur across editions with three source rows per quarter. 內湖焚化廠值勤室門口 and 內湖焚化廠數值勤室門口 remain separate labels without verified alias evidence.', 'Well labels are source text, not a verified longitudinal station identity.'],
  };
  if (publish) {
    const output = path.join(root, 'public/data/groundwater-quality'); await mkdir(output, { recursive: true });
    await replaceFile(path.join(output, 'snapshot.json'), `${JSON.stringify(dataset, null, 2)}\n`);
  }
  console.log(`Converted groundwater: ${records.length} indicator records; observed ${dataset.coverage.firstPeriod}–${dataset.coverage.lastPeriod}.`);
  return dataset;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/convertGroundwaterQuality.ts')) convertGroundwaterQuality().catch(error => { console.error(error); process.exitCode = 1; });
