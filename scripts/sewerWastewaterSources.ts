import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { WaterExpansionRecord, WaterExpansionSource } from '../src/types/waterExpansion';
import { downloadValidatedCsv, replaceFile } from './manualCsvRefresh';

export const sourceHash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
type SourceIdentity = Omit<WaterExpansionSource, 'file' | 'sha256' | 'retrievedAt'>;
export const sewerWastewaterSourceIdentities: Record<'sewer-connections' | 'wastewater-statistics', SourceIdentity> = {
  'sewer-connections': {
    datasetId: 'b84b1ca7-90ca-4f1a-a9a5-e706c04dcda2', title: '臺北市污水下水道用戶接管概況',
    pageUrl: 'https://data.taipei/dataset/detail?id=b84b1ca7-90ca-4f1a-a9a5-e706c04dcda2',
    resourceUrl: 'https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid=e307f280-2162-411a-9cb7-79df874ac606',
  },
  'wastewater-statistics': {
    datasetId: '0ca1226a-14e3-428c-ba60-7064e66b0003', title: '臺北市環境保護按月別（僅水務指標）',
    pageUrl: 'https://data.taipei/dataset/detail?id=0ca1226a-14e3-428c-ba60-7064e66b0003',
    resourceUrl: 'https://tsis.dbas.gov.taipei/statis/webMain.aspx?sys=220&ymf=8701&kind=21&type=0&funid=a04003801&cycle=1&outmode=12&compmode=0&outkind=3&deflst=2&nzo=1',
  },
};

function expectedSourceIdentity(key: string): SourceIdentity {
  if (key !== 'sewer-connections' && key !== 'wastewater-statistics') throw new Error('Unsupported source key');
  return sewerWastewaterSourceIdentities[key];
}

function matchesSourceIdentity(source: SourceIdentity, expected: SourceIdentity): boolean {
  return source.datasetId === expected.datasetId && source.pageUrl === expected.pageUrl && source.resourceUrl === expected.resourceUrl && source.title === expected.title && source.publishedAt === expected.publishedAt;
}

export function sourceNumber(raw: string): Pick<WaterExpansionRecord, 'raw' | 'value' | 'qualifier'> {
  const cleaned = raw.trim().replace(/,/g, '').replace(/%$/, '').trim();
  if (!cleaned || /^(?:-+|—|N\/A)$/i.test(cleaned)) return { raw, value: null, qualifier: 'missing' };
  if (/^ND(?:\s*[<＜]\s*\d+(?:\.\d+)?)?$/i.test(cleaned)) return { raw, value: null, qualifier: 'not_detected' };
  if (/^[<＜]\s*(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) return { raw, value: null, qualifier: 'less_than' };
  const numeric = cleaned;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(numeric)) return { raw, value: null, qualifier: 'unparsed' };
  const value = Number(numeric);
  return Number.isFinite(value) ? { raw, value, qualifier: 'exact' } : { raw, value: null, qualifier: 'unparsed' };
}

export function sourceMonth(raw: string): string {
  const compact = raw.trim().match(/^(\d{3,4})(\d{2})$/);
  const separated = raw.trim().match(/^(\d{2,4})(?:年\s*|[-/])(\d{1,2})月?$/);
  const match = compact ?? separated;
  if (!match) throw new Error(`Invalid source month: ${raw}`);
  const year = Number(match[1]) < 1911 ? Number(match[1]) + 1911 : Number(match[1]);
  const month = Number(match[2]);
  if (year < 1912 || year > 2200 || month < 1 || month > 12) throw new Error(`Invalid source month: ${raw}`);
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function decodeSource(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('big5', { fatal: true }).decode(bytes); }
}

/** Store immutable original bytes first; only the atomic metadata replacement admits them. */
export async function acquireSewerWastewaterSource(root: string, key: string, identity: SourceIdentity, validate: (text: string) => unknown, columns: string[]) {
  if (!matchesSourceIdentity(identity, expectedSourceIdentity(key))) throw new Error('Unexpected source identity');
  const bytes = await downloadValidatedCsv(identity.resourceUrl, { columns, hasUsableRow: row => Object.values(row).some(Boolean) });
  validate(decodeSource(bytes));
  const sha256 = sourceHash(bytes);
  const source: WaterExpansionSource = { ...identity, file: `source-${sha256}.csv`, sha256, retrievedAt: new Date().toISOString() };
  const directory = path.join(root, 'data/raw', key);
  await mkdir(directory, { recursive: true });
  await replaceFile(path.join(directory, source.file), bytes);
  await replaceFile(path.join(directory, 'source-metadata.json'), `${JSON.stringify({ schemaVersion: '1.0.0', source }, null, 2)}\n`);
  return source;
}

export async function readSewerWastewaterSource(root: string, key: string, datasetId: string) {
  const expected = expectedSourceIdentity(key);
  const directory = path.join(root, 'data/raw', key);
  const metadata = JSON.parse(await readFile(path.join(directory, 'source-metadata.json'), 'utf8')) as { schemaVersion: string; source: WaterExpansionSource };
  const source = metadata?.source;
  if (metadata?.schemaVersion !== '1.0.0' || !source || typeof source !== 'object' || datasetId !== expected.datasetId || !matchesSourceIdentity(source, expected)) throw new Error('Unexpected source identity');
  if (typeof source.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(source.sha256) || source.file !== `source-${source.sha256}.csv`) throw new Error('Unsupported source metadata');
  if (typeof source.retrievedAt !== 'string' || !Number.isFinite(Date.parse(source.retrievedAt)) || new Date(source.retrievedAt).toISOString() !== source.retrievedAt) throw new Error('Invalid source retrieval date');
  const bytes = await readFile(path.join(directory, source.file));
  if (sourceHash(bytes) !== source.sha256) throw new Error('Accepted source hash mismatch');
  return { source, text: decodeSource(bytes) };
}
