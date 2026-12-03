import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { preparednessCsv } from './buildPreparednessDecisionSnapshot';
import { replaceFile } from './manualCsvRefresh';
import type { WaterExpansionRecord, WaterExpansionSource } from '../src/types/waterExpansion';

export const sourceHash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export function sourceCsv(bytes: Uint8Array): Record<string, string>[] {
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder('big5', { fatal: true }).decode(bytes); }
  if (/^\s*</.test(text)) throw new Error('Expected CSV, received markup');
  return preparednessCsv(text);
}

export function sourceQuantity(raw: string): Pick<WaterExpansionRecord, 'raw' | 'value' | 'qualifier'> {
  const normalized = raw.trim();
  if (!normalized || /^[-—–]+$/.test(normalized)) return { raw, value: null, qualifier: 'missing' };
  if (/^ND(?:\s*[<＜]\s*\d+(?:\.\d+)?)?$/i.test(normalized)) return { raw, value: null, qualifier: 'not_detected' };
  if (/^[<＜]\s*(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return { raw, value: null, qualifier: 'less_than' };
  const numeric = normalized.replaceAll(',', '').replace(/%$/, '');
  const value = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(numeric) ? Number(numeric) : NaN;
  return Number.isFinite(value) ? { raw, value, qualifier: 'exact' } : { raw, value: null, qualifier: 'unparsed' };
}

export async function boundedSourceDownload(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok || response.status === 206 || !response.body) throw new Error(`Official download failed: HTTP ${response.status}`);
  const maximum = 1024 * 1024;
  if (Number(response.headers.get('content-length')) > maximum) { await response.body.cancel(); throw new Error('Official CSV exceeded download limit'); }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maximum) throw new Error('Official CSV exceeded download limit');
      chunks.push(chunk.value);
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  return Buffer.concat(chunks, size);
}

export type AuditedSource = { datasetId: string; title: string; resourceId: string; file: string; publishedAt: string };
export function sourceDefinition(entry: AuditedSource, bytes: Uint8Array, retrievedAt: string): WaterExpansionSource {
  return { datasetId: entry.datasetId, title: entry.title, pageUrl: `https://data.taipei/dataset/detail?id=${entry.datasetId}`, resourceUrl: `https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid=${entry.resourceId}`, file: entry.file, sha256: sourceHash(bytes), retrievedAt, publishedAt: entry.publishedAt };
}

// Validate every selected response before replacing any accepted input. Content-addressed
// file names keep the previous manifest usable even if a later disk write fails.
export async function fetchAuditedSources(root: string, key: string, entries: AuditedSource[], validate: (bytes: Buffer, entry: AuditedSource) => void) {
  const directory = path.join(root, 'data/raw', key);
  const retrievedAt = new Date().toISOString();
  const downloads = await Promise.all(entries.map(async entry => {
    const source = sourceDefinition(entry, new Uint8Array(), retrievedAt);
    const bytes = await boundedSourceDownload(source.resourceUrl);
    validate(bytes, entry);
    const file = `${path.basename(entry.file, '.csv')}-${sourceHash(bytes).slice(0, 16)}.csv`;
    return { bytes, source: sourceDefinition({ ...entry, file }, bytes, retrievedAt) };
  }));
  await mkdir(directory, { recursive: true });
  for (const download of downloads) await replaceFile(path.join(directory, download.source.file), download.bytes);
  await replaceFile(path.join(directory, 'source-metadata.json'), `${JSON.stringify({ sources: downloads.map(item => item.source) }, null, 2)}\n`);
  return downloads.map(item => item.source);
}

export async function readAcceptedSources(root: string, key: string, entries: AuditedSource[]): Promise<Array<{ source: WaterExpansionSource; bytes: Buffer }>> {
  const directory = path.join(root, 'data/raw', key);
  const metadata: { sources: WaterExpansionSource[] } = JSON.parse(await readFile(path.join(directory, 'source-metadata.json'), 'utf8'));
  if (!Array.isArray(metadata.sources) || metadata.sources.length !== entries.length) throw new Error('Invalid source manifest');
  const seen = new Set<string>();
  return Promise.all(metadata.sources.map(async source => {
    const expected = entries.find(entry => source.resourceUrl === `https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid=${entry.resourceId}`);
    if (!expected || source.datasetId !== expected.datasetId || source.pageUrl !== `https://data.taipei/dataset/detail?id=${expected.datasetId}` || source.title !== expected.title || source.publishedAt !== expected.publishedAt || !source.retrievedAt || path.basename(source.file) !== source.file || !/^[a-f0-9]{64}$/.test(source.sha256) || seen.has(source.resourceUrl)) throw new Error('Unexpected source identity');
    seen.add(source.resourceUrl);
    const bytes = await readFile(path.join(directory, source.file));
    if (sourceHash(bytes) !== source.sha256) throw new Error('Source hash mismatch');
    return { source, bytes };
  }));
}
