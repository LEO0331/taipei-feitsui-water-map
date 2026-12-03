import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { replaceFile } from './manualCsvRefresh';
import { parseHydrometDate, hydrometColumnMap, normalizeHydrometColumnName } from '../src/utils/hydromet';
import { parseOperationDate, operationColumnMap, normalizeOperationColumnName } from '../src/utils/operation';
import { normalizeColumnName, parameterColumnMap } from '../src/utils/waterQuality';

export type FeitsuiArea = 'water' | 'hydromet' | 'operation';
const datasets: Record<FeitsuiArea, string> = {
  water: 'dd7001c8-7a87-4294-a52a-e2c14bc49d88',
  hydromet: 'd58d2528-a453-4ffc-b231-fd3f4ef24b34',
  operation: 'e6189636-9972-4c65-8a8b-5607a867c6be',
};
export type FeitsuiResource = { id: string; title: string; period: string; sourceUpdatedAt: string; downloadUrl: string };

export function feitsuiPeriod(title: string): string | null {
  const match = title.trim().match(/(\d{2,4})年\s*(\d{1,2})月/) ?? title.trim().match(/月報表\s*(\d{3})(\d{2})$/);
  if (!match) return null;
  const rawYear = Number(match[1]);
  const year = rawYear < 1911 ? rawYear + 1911 : rawYear;
  const month = Number(match[2]);
  return year >= 1980 && year <= 2100 && month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, '0')}` : null;
}

/** Resolve only resource objects bound to this catalogue, never arbitrary UUIDs in HTML. */
export function discoverFeitsuiResources(html: string, area: FeitsuiArea): FeitsuiResource[] {
  const script = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error('Official catalogue resource metadata missing');
  const values: unknown[] = JSON.parse(script);
  const resources: FeitsuiResource[] = [];
  const seen = new Set<string>();
  for (const candidate of values) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
    const object = candidate as Record<string, number>;
    if (!('rid' in object) || !('url' in object) || !('name' in object)) continue;
    const id = values[object.rid], title = values[object.name], relativeUrl = values[object.url];
    if (typeof id !== 'string' || typeof title !== 'string' || typeof relativeUrl !== 'string') continue;
    if (!/^[a-f0-9-]{36}$/.test(id) || relativeUrl !== `/api/dataset/${datasets[area]}/resource/${id}/download`) continue;
    const requiredTitle = area === 'water' ? /水質月報表/ : area === 'hydromet' ? /氣象.*月報表/ : /水庫運轉資料/;
    const period = feitsuiPeriod(title);
    if (!period || !requiredTitle.test(title) || seen.has(id)) continue;
    seen.add(id);
    resources.push({ id, title, period, sourceUpdatedAt: String(values[object.last_modified] ?? ''), downloadUrl: `https://data.taipei${relativeUrl}` });
  }
  if (!resources.length) throw new Error('No dataset-bound monthly resources found');
  return resources.sort((a, b) => a.period.localeCompare(b.period));
}

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok || response.status === 206 || !response.body) throw new Error(`Source HTTP ${response.status}`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > 8 * 1024 * 1024) throw new Error('Source exceeds 8 MiB');
      chunks.push(next.value);
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  return Buffer.concat(chunks, size);
}

export function validateFeitsuiRows(payload: unknown, area: FeitsuiArea, period: string): Record<string, unknown>[] {
  const result = (payload as { result?: { count?: number; results?: unknown[] } } | null)?.result;
  if (!result || !Array.isArray(result.results) || !result.results.length || result.results.length > 100 || result.count !== result.results.length) throw new Error('Incomplete/empty monthly API response');
  const rows = result.results as Record<string, unknown>[];
  if (rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) throw new Error('Invalid source row');
  const normalize = area === 'water' ? normalizeColumnName : area === 'hydromet' ? normalizeHydrometColumnName : normalizeOperationColumnName;
  const columns = area === 'water' ? parameterColumnMap : area === 'hydromet' ? hydrometColumnMap : operationColumnMap;
  const keys = new Set(Object.keys(rows[0]).map(key => normalize(key).toLowerCase()));
  if (!Object.values(columns).every(aliases => aliases.some(alias => keys.has(normalize(alias).toLowerCase())))) throw new Error('Monthly API schema does not match dataset');
  if (area === 'water') {
    if (!rows.some(row => typeof row['檢驗項目'] === 'string' && String(row['檢驗項目']).trim())) throw new Error('No sampling stations');
  } else {
    // Some official monthly exports pad shorter months with entirely blank rows.
    // Retain those bytes, but never invent a calendar date or a measurement.
    const datedRows = rows.filter(row => {
      if (area === 'operation' && /^(日平均|平均|合計|總計)$/.test(String(row['日期'] ?? '').trim())) return false;
      if (String(row['日期'] ?? '').trim()) return true;
      if (Object.entries(row).some(([key, value]) => !key.startsWith('_') && String(value ?? '').trim())) throw new Error('Undated measurement row');
      return false;
    });
    if (!datedRows.length) throw new Error('No dated monthly observations');
    const dates = datedRows.map(row => area === 'hydromet' ? parseHydrometDate(String(row['日期'] ?? '')) : parseOperationDate(String(row['日期'] ?? ''), period));
    const duplicateDates = dates.filter((date, index) => dates.indexOf(date) !== index);
    if (duplicateDates.length) throw new Error(`Monthly dates duplicate: ${[...new Set(duplicateDates)].join(', ')}`);
    const invalidDates = dates.filter(date => Number.isNaN(Date.parse(date)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date);
    if (invalidDates.length) throw new Error(`Monthly dates invalid: ${invalidDates.join(', ')}`);
    const wrongPeriod = dates.filter(date => !date.startsWith(`${period}-`));
    if (wrongPeriod.length) throw new Error(`Monthly dates disagree with source period ${period}: ${wrongPeriod.join(', ')}`);
  }
  return rows;
}

export async function refreshFeitsuiResources(area: FeitsuiArea, root = process.cwd(), force = process.argv.includes('--force')) {
  const datasetDetailUrl = `https://data.taipei/dataset/detail?id=${datasets[area]}`;
  const rawDir = path.join(root, `data/raw/feitsui-${area}`);
  const byteDir = path.join(rawDir, 'source-bytes');
  await mkdir(byteDir, { recursive: true });
  const catalogue = await download(datasetDetailUrl);
  const resources = discoverFeitsuiResources(catalogue.toString('utf8'), area);
  const prior = JSON.parse(await readFile(path.join(rawDir, 'resource-index.json'), 'utf8').catch(() => '{"resources":[]}'));
  const oldIndex = new Map<string, Record<string, unknown>>((prior.resources ?? []).map((item: {id:string}) => [item.id, item]));
  const index: Record<string, unknown>[] = [];
  const errors: { id: string; title: string; error: string }[] = [];
  for (const resource of resources) {
    const file = `${resource.id}.json`, target = path.join(rawDir, file);
    const apiUrl = `https://data.taipei/api/v1/dataset/${resource.id}?scope=resourceAquire&limit=1000&offset=0`;
    try {
      const existing = await readFile(target, 'utf8').catch(() => undefined);
      if (existing && !force) {
        const envelope = JSON.parse(existing);
        // Existing accepted historical bytes are retained; validation applies to every newly acquired resource.
        index.push({ ...oldIndex.get(resource.id), ...resource, file, recordCount: envelope.result?.results?.length ?? 0, apiUrl, status: 'retained' });
        continue;
      }
      const bytes = await download(apiUrl);
      const payload = JSON.parse(bytes.toString('utf8'));
      let rows: Record<string, unknown>[];
      try { rows = validateFeitsuiRows(payload, area, resource.period); }
      catch (error) {
        // Rejected evidence stays outside the converter's accepted input directory.
        await replaceFile(path.join(byteDir, `excluded-${resource.id}.json`), bytes);
        throw error;
      }
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      await replaceFile(path.join(byteDir, `${resource.id}.json`), bytes);
      await replaceFile(target, `${JSON.stringify({ resource: {id:resource.id,title:resource.title}, result:payload.result }, null, 2)}\n`);
      index.push({ ...resource, file, recordCount: rows.length, apiUrl, fetchedAt: new Date().toISOString(), sha256, originalBytes: `source-bytes/${resource.id}.json`, status: 'fetched' });
    } catch (error) { errors.push({ id: resource.id, title: resource.title, error: String(error) }); }
  }
  // Retain last-good resource entries if a refresh fails; failed new acquisitions remain explicit gaps.
  for (const error of errors) { const previous = oldIndex.get(error.id); if (previous) index.push(previous); }
  if (!index.length) throw new Error(`No ${area} source resources available`);
  await replaceFile(path.join(rawDir, 'resource-index.json'), `${JSON.stringify({ datasetDetailUrl, reviewedAt: new Date().toISOString(), resources:index, errors }, null, 2)}\n`);
  await replaceFile(path.join(byteDir, 'catalogue.html'), catalogue);
  console.log(`${area}: ${index.length} admitted/retained resources; ${index.filter(item=>item.status==='fetched').length} downloaded; ${errors.length} failed.`);
  if (errors.length) throw new Error(`${area} refresh incomplete; see resource-index.json. Previous source files retained.`);
}
