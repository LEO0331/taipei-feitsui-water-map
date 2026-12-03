import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { convertGroundwaterQuality, groundwaterSources, parseGroundwaterQuality } from '../scripts/convertGroundwaterQuality';
import { convertLeakageRates, parseLeakageRates } from '../scripts/convertLeakageRates';
import { fetchLeakageRates } from '../scripts/fetchLeakageRates';
import { sourceQuantity } from '../scripts/groundwaterSources';

test('groundwater quantities preserve censoring, missingness, source strings and actual zero', () => {
  for (const [raw, qualifier] of [['ND', 'not_detected'], ['ND<0.03', 'not_detected'], ['<10', 'less_than'], ['-', 'missing'], ['', 'missing'], ['malformed', 'unparsed']] as const) {
    assert.deepEqual(sourceQuantity(raw), { raw, value: null, qualifier });
  }
  assert.deepEqual(sourceQuantity('0'), { raw: '0', value: 0, qualifier: 'exact' });
  assert.deepEqual(sourceQuantity('1.25e-3'), { raw: '1.25e-3', value: 0.00125, qualifier: 'exact' });
});

test('accepted groundwater editions retain quarter grain and empty published quarters without inflating observed coverage', async () => {
  const dataset = await convertGroundwaterQuality(process.cwd(), false);
  assert.equal(dataset.records.length, 768);
  assert.equal(dataset.metrics.length, 16);
  assert.equal(dataset.sources.length, 4);
  assert.deepEqual(dataset.coverage, { firstPeriod: '2023-Q1', lastPeriod: '2026-Q3' });
  assert.equal(dataset.records.filter(record => record.period === '2026-Q4').length, 48);
  assert.ok(dataset.records.filter(record => record.period === '2026-Q4').every(record => record.value === null && record.qualifier === 'missing'));
  assert.equal(new Set(dataset.records.map(record => `${record.sourceFile}:${record.sourceRow}`)).size, 48);
  assert.equal(new Set(dataset.records.map(record => record.id)).size, dataset.records.length);
  assert.ok(dataset.records.some(record => record.raw === 'ND<0.03' && record.value === null));
  assert.ok(dataset.records.every(record => !Object.hasOwn(record, 'latitude') && !Object.hasOwn(record, 'longitude')));
  const source = dataset.sources.find(item => item.title === groundwaterSources.at(-1)!.title)!;
  const bytes = await readFile(path.join('data/raw/groundwater-quality', source.file));
  const text = new TextDecoder('big5').decode(bytes);
  assert.throws(() => parseGroundwaterQuality(Buffer.from(text.replace('1,1,北投區', '5,1,北投區')), source), /Invalid groundwater period/);
  const lines = text.trim().split(/\r?\n/);
  assert.throws(() => parseGroundwaterQuality(Buffer.from(`${text.trim()}\n${lines[1]}\n`), source), /Duplicate groundwater/);
});

test('official leakage uses actual ROC years through 2025 and rejects invalid rates, duplicate years and markup', async () => {
  const dataset = await convertLeakageRates(process.cwd(), false);
  assert.equal(dataset.records.length, 20);
  assert.deepEqual(dataset.coverage, { firstPeriod: '2006', lastPeriod: '2025' });
  assert.equal(dataset.records.at(-1)?.value, 9.98);
  assert.equal(dataset.records.at(-1)?.raw, '9.98');
  assert.equal(dataset.metrics[0].unit, '%');
  const source = { file: 'fixture.csv' };
  const header = '項次,機關名稱,年度,漏水率,備註\n';
  assert.throws(() => parseLeakageRates(Buffer.from(`${header}1,北水處,114,101,\n`), source), /Invalid leakage-rate/);
  assert.throws(() => parseLeakageRates(Buffer.from(`${header}1,北水處,114,10,\n2,北水處,114,11,\n`), source), /Duplicate annual/);
  assert.throws(() => parseLeakageRates(Buffer.from('<html>Unavailable</html>'), source), /markup/);
});

test('failed leakage refresh and hash mismatch retain accepted sources and public snapshot', async t => {
  const root = await mkdtemp(path.join(process.cwd(), '.leakage-test-'));
  t.after(async () => { assert.equal(path.dirname(path.resolve(root)), path.resolve(process.cwd())); await rm(root, { recursive: true, force: true }); });
  const raw = path.join(root, 'data/raw/leakage-rates');
  const output = path.join(root, 'public/data/leakage-rates');
  await mkdir(raw, { recursive: true }); await mkdir(output, { recursive: true });
  const metadata = await readFile('data/raw/leakage-rates/source-metadata.json');
  const manifest = JSON.parse(metadata.toString('utf8'));
  const file = manifest.sources[0].file;
  const bytes = await readFile(path.join('data/raw/leakage-rates', file));
  await writeFile(path.join(raw, 'source-metadata.json'), metadata);
  await writeFile(path.join(raw, file), bytes);
  await writeFile(path.join(output, 'snapshot.json'), 'last accepted snapshot');
  const network = t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    assert.ok(init?.signal instanceof AbortSignal);
    return new Response('<html>unavailable</html>');
  });
  await assert.rejects(fetchLeakageRates(root), /markup/);
  assert.deepEqual(await readFile(path.join(raw, 'source-metadata.json')), metadata);
  assert.deepEqual(await readFile(path.join(raw, file)), bytes);
  network.mock.mockImplementation(async () => new Response(bytes, { status: 206 }));
  await assert.rejects(fetchLeakageRates(root), /HTTP 206/);
  network.mock.mockImplementation(async () => new Response('x'.repeat(1024 * 1024 + 1)));
  await assert.rejects(fetchLeakageRates(root), /download limit/);
  await writeFile(path.join(raw, file), 'changed bytes');
  await assert.rejects(convertLeakageRates(root), /Source hash mismatch/);
  assert.equal(await readFile(path.join(output, 'snapshot.json'), 'utf8'), 'last accepted snapshot');
});
