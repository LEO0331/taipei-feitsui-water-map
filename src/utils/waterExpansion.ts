import type { WaterExpansionDataset, WaterExpansionKey, WaterExpansionRecord } from '../types/waterExpansion';
import { spreadsheetCsvCell } from './csvExport';

const periodPattern = /^\d{4}(?:-(?:0[1-9]|1[0-2]|Q[1-4]))?$/;
const qualifiers = new Set(['exact', 'less_than', 'not_detected', 'missing', 'unparsed']);
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const label = (value: unknown) => object(value) && typeof value.zh === 'string' && typeof value.en === 'string';
const string = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const https = (value: unknown) => {
  if (!string(value)) return false;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
};

/** Validate local snapshots before rendering links, charts or exports. */
export function isWaterExpansionDataset(value: unknown, key: WaterExpansionKey): value is WaterExpansionDataset {
  if (!object(value) || value.schemaVersion !== '1.0.0' || value.key !== key || !label(value.title) || !label(value.description) || !label(value.notice) || !string(value.publisher)) return false;
  if (!Array.isArray(value.sources) || !value.sources.length || value.sources.length > 100 || !Array.isArray(value.metrics) || !value.metrics.length || value.metrics.length > 100 || !Array.isArray(value.records) || value.records.length > 200_000 || !Array.isArray(value.issues) || !value.issues.every(issue => typeof issue === 'string')) return false;
  if (!object(value.coverage) || !string(value.coverage.firstPeriod) || !string(value.coverage.lastPeriod) || !periodPattern.test(value.coverage.firstPeriod) || !periodPattern.test(value.coverage.lastPeriod) || value.coverage.firstPeriod > value.coverage.lastPeriod) return false;
  const sourceFiles = new Set<string>();
  for (const source of value.sources) {
    if (!object(source) || !string(source.datasetId) || !string(source.title) || !string(source.file) || !https(source.pageUrl) || !https(source.resourceUrl) || typeof source.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(source.sha256) || typeof source.retrievedAt !== 'string' || !Number.isFinite(Date.parse(source.retrievedAt)) || (source.publishedAt !== undefined && typeof source.publishedAt !== 'string')) return false;
    sourceFiles.add(source.file);
  }
  const metricIds = new Set<string>();
  for (const metric of value.metrics) {
    if (!object(metric) || !string(metric.id) || metricIds.has(metric.id) || !label(metric.label) || typeof metric.unit !== 'string') return false;
    metricIds.add(metric.id);
  }
  const ids = new Set<string>();
  for (const record of value.records) {
    if (!object(record) || !string(record.id) || ids.has(record.id) || !string(record.period) || !periodPattern.test(record.period) || !string(record.area) || !string(record.metric) || !metricIds.has(record.metric) || typeof record.raw !== 'string' || !string(record.qualifier) || !qualifiers.has(record.qualifier) || !string(record.sourceFile) || !sourceFiles.has(record.sourceFile) || typeof record.sourceRow !== 'number' || !Number.isInteger(record.sourceRow) || record.sourceRow < 1) return false;
    if (record.value !== null && (typeof record.value !== 'number' || !Number.isFinite(record.value))) return false;
    if (record.qualifier === 'exact' && record.value === null) return false;
    if (record.qualifier !== 'exact' && record.value !== null) return false;
    ids.add(record.id);
  }
  return true;
}

export function validateWaterExpansionDataset(value: unknown, key: WaterExpansionKey): WaterExpansionDataset {
  if (!isWaterExpansionDataset(value, key)) throw new Error(`Invalid ${key} snapshot`);
  return value;
}

export type WaterExpansionFilters = { metric: string; area: string; year: string; search: string };
export function filterWaterExpansionRecords(dataset: WaterExpansionDataset, filters: WaterExpansionFilters): WaterExpansionRecord[] {
  const query = filters.search.trim().toLocaleLowerCase();
  return dataset.records.filter(row => row.metric === filters.metric && (!filters.area || row.area === filters.area) && (filters.year === 'all' || row.period.startsWith(filters.year)) && (!query || `${row.period} ${row.area} ${waterExpansionAreaLabel(row.area, 'en')} ${row.raw} ${row.sourceFile}`.toLocaleLowerCase().includes(query)))
    .sort((a, b) => a.period.localeCompare(b.period) || a.area.localeCompare(b.area) || a.id.localeCompare(b.id));
}

export function isCityTotal(area: string): boolean {
  return /^(?:全市(?:總計|合計)?|總計|合計|[臺台]北市(?:總計|合計)?|Taipei(?: City)?|City total)$/i.test(area.trim());
}

export function waterExpansionAreaLabel(area: string, language: 'zh' | 'en'): string {
  if (language === 'zh') return area;
  if (isCityTotal(area)) return 'Taipei city total';
  const districts: Record<string, string> = { 中正區: 'Zhongzheng', 大同區: 'Datong', 中山區: 'Zhongshan', 松山區: 'Songshan', 大安區: 'Daan', 萬華區: 'Wanhua', 信義區: 'Xinyi', 士林區: 'Shilin', 北投區: 'Beitou', 內湖區: 'Neihu', 南港區: 'Nangang', 文山區: 'Wenshan' };
  return districts[area] ? `${districts[area]} District` : area;
}

/** One area and metric per series; duplicate observations are never averaged. */
export function waterExpansionSeries(records: WaterExpansionRecord[]): Array<{ period: string; value: number | null }> {
  if (!records.length) return [];
  const groups = new Map<string, WaterExpansionRecord[]>();
  for (const row of records) groups.set(row.period, [...(groups.get(row.period) ?? []), row]);
  const periods = [...groups.keys()].sort();
  const first = periods[0], last = periods.at(-1)!;
  const grain = /^\d{4}$/.test(first) ? 1 : first.includes('-Q') ? 4 : 12;
  const ordinal = (period: string) => Number(period.slice(0, 4)) * grain + (grain === 1 ? 0 : Number(period.slice(grain === 4 ? 6 : 5)) - 1);
  const start = ordinal(first), end = ordinal(last);
  const completePeriods = end - start < 1000 ? Array.from({ length: end - start + 1 }, (_, index) => {
    const n = start + index, year = Math.floor(n / grain);
    return grain === 1 ? String(year) : `${year}-${grain === 4 ? `Q${n % grain + 1}` : String(n % grain + 1).padStart(2, '0')}`;
  }) : periods;
  return completePeriods.map(period => {
    const rows = groups.get(period) ?? [];
    const row = rows[0];
    return { period, value: rows.length === 1 && row.qualifier === 'exact' ? row.value : null };
  });
}

export function waterExpansionCsv(dataset: WaterExpansionDataset, records: WaterExpansionRecord[]): string {
  const metrics = new Map(dataset.metrics.map(metric => [metric.id, metric]));
  const sources = new Map(dataset.sources.map(source => [source.file, source]));
  const lines: unknown[][] = [['Period', 'Area', 'Metric', 'Metric English', 'Unit', 'Raw value', 'Parsed exact numeric value', 'Qualifier', 'Source file', 'Source row', 'Dataset ID', 'Source URL', 'Retrieved at', 'Source SHA-256']];
  for (const row of records) {
    const metric = metrics.get(row.metric), source = sources.get(row.sourceFile);
    lines.push([row.period, row.area, metric?.label.zh, metric?.label.en, metric?.unit, row.raw, row.value, row.qualifier, row.sourceFile, row.sourceRow, source?.datasetId, source?.resourceUrl, source?.retrievedAt, source?.sha256]);
  }
  return `\uFEFF${lines.map(row => row.map(spreadsheetCsvCell).join(',')).join('\r\n')}\r\n`;
}
