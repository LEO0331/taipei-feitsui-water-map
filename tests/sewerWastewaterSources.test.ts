import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { buildSewerConnectionsDataset, convertSewerConnections, parseSewerConnectionsCsv, sewerConnectionsColumns } from '../scripts/convertSewerConnections';
import { buildWastewaterStatisticsDataset, convertWastewaterStatistics, parseWastewaterStatisticsCsv, wastewaterStatisticsColumns } from '../scripts/convertWastewaterStatistics';
import { fetchSewerConnections } from '../scripts/fetchSewerConnections';
import { fetchWastewaterStatistics } from '../scripts/fetchWastewaterStatistics';
import { readSewerWastewaterSource, sourceMonth, sourceNumber } from '../scripts/sewerWastewaterSources';

const sewerCsv = `${sewerConnectionsColumns.join(',')}\n11510,總計,970140,828,6678,977646,1158306,83.76\n11510,松山區,77581,0,344,77925,85093,91.17\n`;
const wastewaterCsv = `${wastewaterStatisticsColumns.map(column => JSON.stringify(column)).join(',')}\n"87年 1月",0,34.52,9.7,11,27\n"98年 5月",60.46,100.11,9.9,4.6,12.2\n"115年 10月",83.76,90.16,3.1,3.1,2.8\n`;

test('sewer and wastewater parsers preserve source periods, zero and detection/missing qualifiers', () => {
  assert.equal(sourceMonth('11510'), '2026-10');
  assert.equal(sourceMonth('87年 1月'), '1998-01');
  assert.equal(sourceMonth('2026-10'), '2026-10');
  assert.throws(() => sourceMonth('11513'), /Invalid source month/);
  assert.throws(() => sourceMonth('not a month'), /Invalid source month/);
  assert.deepEqual(sourceNumber('0'), { raw: '0', value: 0, qualifier: 'exact' });
  assert.deepEqual(sourceNumber('<10'), { raw: '<10', value: null, qualifier: 'less_than' });
  assert.deepEqual(sourceNumber('ND<0.01'), { raw: 'ND<0.01', value: null, qualifier: 'not_detected' });
  assert.deepEqual(sourceNumber('＜10'), { raw: '＜10', value: null, qualifier: 'less_than' });
  assert.deepEqual(sourceNumber('ND'), { raw: 'ND', value: null, qualifier: 'not_detected' });
  assert.deepEqual(sourceNumber('-'), { raw: '-', value: null, qualifier: 'missing' });
  assert.deepEqual(sourceNumber(''), { raw: '', value: null, qualifier: 'missing' });
  assert.equal(sourceNumber('malformed').qualifier, 'unparsed');
});

test('sewer connection published rates and city/district rows remain independent original values', () => {
  const records = parseSewerConnectionsCsv(sewerCsv, 'fixture.csv');
  assert.equal(records.length, 12);
  assert.equal(records.find(record => record.area === '總計' && record.metric === 'connectionRate')?.value, 83.76);
  assert.equal(records.find(record => record.area === '總計' && record.metric === 'totalConnections')?.value, 977646);
  assert.equal(records.find(record => record.area === '松山區' && record.metric === 'privateSewerConnections')?.value, 0);
  assert.ok(records.every(record => record.sourceFile === 'fixture.csv' && record.sourceRow >= 2));
  const qualified = parseSewerConnectionsCsv(sewerCsv.replace(',83.76', ',ND'));
  assert.equal(qualified.find(record => record.metric === 'connectionRate')?.qualifier, 'not_detected');
});

test('water-only statistics retain above-100 published treatment values and reject bad schemas/duplicate months', () => {
  const records = parseWastewaterStatisticsCsv(wastewaterCsv);
  assert.equal(records.length, 15);
  assert.equal(records.find(record => record.period === '2009-05' && record.metric === 'treatmentRate')?.value, 100.11);
  assert.equal(records.find(record => record.period === '1998-01' && record.metric === 'connectionRate')?.raw, '0');
  assert.ok(!records.some(record => /air|PM2|空氣/.test(record.metric)));
  assert.throws(() => parseWastewaterStatisticsCsv(wastewaterCsv.replace('污水處理率[%]', 'wrong column')), /schema mismatch/);
  assert.throws(() => parseWastewaterStatisticsCsv(wastewaterCsv + '"115年 10月",83.76,90.16,3.1,3.1,2.8\n'), /Duplicate wastewater/);
  assert.throws(() => parseSewerConnectionsCsv(sewerCsv + '11510,總計,970140,828,6678,977646,1158306,83.76\n'), /Duplicate sewer/);
  assert.throws(() => parseSewerConnectionsCsv(sewerCsv + '"unfinished'), /Unclosed/);
});

test('accepted official sewer and water monthly snapshots reproduce actual source coverage without air metrics', async () => {
  const sewer = await readSewerWastewaterSource(process.cwd(), 'sewer-connections', 'b84b1ca7-90ca-4f1a-a9a5-e706c04dcda2');
  const statistics = await readSewerWastewaterSource(process.cwd(), 'wastewater-statistics', '0ca1226a-14e3-428c-ba60-7064e66b0003');
  const district = buildSewerConnectionsDataset(sewer.text, sewer.source);
  const monthly = buildWastewaterStatisticsDataset(statistics.text, statistics.source);
  assert.equal(district.records.length, 78);
  assert.equal(new Set(district.records.map(record => record.area)).size, 13);
  assert.deepEqual(district.coverage, { firstPeriod: '2026-10', lastPeriod: '2026-10' });
  assert.equal(monthly.records.length, 1730);
  assert.equal(new Set(monthly.records.map(record => record.period)).size, 346);
  assert.deepEqual(monthly.coverage, { firstPeriod: '1998-01', lastPeriod: '2026-10' });
  assert.equal(monthly.metrics.length, 5);
  assert.ok(monthly.issues.some(issue => issue.includes('literal source zeros')));
  assert.ok(monthly.issues.some(issue => issue.includes('exceed 100%')));
  assert.deepEqual(district, JSON.parse(await readFile('public/data/sewer-connections/snapshot.json', 'utf8')));
  assert.deepEqual(monthly, JSON.parse(await readFile('public/data/wastewater-statistics/snapshot.json', 'utf8')));
});

test('failed CSV refresh never replaces accepted bytes or admission metadata', async t => {
  const root = await mkdtemp(path.join(process.cwd(), '.sewer-source-test-'));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(root)), path.resolve(process.cwd()));
    await rm(root, { recursive: true, force: true });
  });
  let response = new Response('<html>Unavailable</html>');
  const network = t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    assert.ok(init?.signal instanceof AbortSignal);
    return response;
  });
  for (const [key, refresh, accepted] of [
    ['sewer-connections', fetchSewerConnections, sewerCsv],
    ['wastewater-statistics', fetchWastewaterStatistics, wastewaterCsv],
  ] as const) {
    const directory = path.join(root, 'data/raw', key);
    await mkdir(directory, { recursive: true });
    const metadata = path.join(directory, 'source-metadata.json');
    await writeFile(metadata, 'previous accepted metadata');
    await writeFile(path.join(directory, 'accepted.csv'), 'previous accepted bytes');
    network.mock.resetCalls();
    await refresh(root, false);
    assert.equal(network.mock.callCount(), 0);
    response = new Response('<html>Unavailable</html>');
    await assert.rejects(refresh(root, true), /expected dataset/);
    response = new Response(null, { status: 503 });
    await assert.rejects(refresh(root, true), /HTTP 503/);
    response = new Response(`${accepted}"unfinished`);
    await assert.rejects(refresh(root, true), /Unclosed/);
    assert.equal(await readFile(metadata, 'utf8'), 'previous accepted metadata');
    assert.equal(await readFile(path.join(directory, 'accepted.csv'), 'utf8'), 'previous accepted bytes');
    response = new Response(accepted);
    await refresh(root, true);
    const admitted = JSON.parse(await readFile(metadata, 'utf8')).source;
    assert.equal(await readFile(path.join(directory, admitted.file), 'utf8'), accepted);
  }
});

test('tampered accepted sewer bytes fail conversion without replacing previous public snapshot', async t => {
  const root = await mkdtemp(path.join(process.cwd(), '.sewer-convert-test-'));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(root)), path.resolve(process.cwd()));
    await rm(root, { recursive: true, force: true });
  });
  const accepted = JSON.parse(await readFile('data/raw/sewer-connections/source-metadata.json', 'utf8'));
  const raw = path.join(root, 'data/raw/sewer-connections');
  const output = path.join(root, 'public/data/sewer-connections');
  await mkdir(raw, { recursive: true });
  await mkdir(output, { recursive: true });
  await writeFile(path.join(raw, 'source-metadata.json'), JSON.stringify(accepted));
  await writeFile(path.join(raw, accepted.source.file), 'changed source');
  await writeFile(path.join(output, 'snapshot.json'), 'previous snapshot');
  await assert.rejects(convertSewerConnections(root), /hash mismatch/);
  assert.equal(await readFile(path.join(output, 'snapshot.json'), 'utf8'), 'previous snapshot');
});

test('metadata-only provenance corruption fails both conversions before replacing previous snapshots', async t => {
  const root = await mkdtemp(path.join(process.cwd(), '.sewer-provenance-test-'));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(root)), path.resolve(process.cwd()));
    await rm(root, { recursive: true, force: true });
  });
  for (const [key, convert] of [['sewer-connections', convertSewerConnections], ['wastewater-statistics', convertWastewaterStatistics]] as const) {
    const accepted = JSON.parse(await readFile(`data/raw/${key}/source-metadata.json`, 'utf8'));
    const bytes = await readFile(path.join('data/raw', key, accepted.source.file));
    const raw = path.join(root, 'data/raw', key), output = path.join(root, 'public/data', key);
    await mkdir(raw, { recursive: true });
    await mkdir(output, { recursive: true });
    await writeFile(path.join(raw, accepted.source.file), bytes);
    await writeFile(path.join(output, 'snapshot.json'), 'previous snapshot');
    const mutations = [
      { datasetId: 'wrong-dataset' },
      { resourceUrl: 'https://example.invalid/another.csv' },
      { pageUrl: 'https://data.taipei/dataset/detail?id=wrong-dataset' },
      { title: 'Unrelated official dataset' },
      { publishedAt: '2026-01-01' },
      { file: `source-${'0'.repeat(64)}.csv` },
      { sha256: '0'.repeat(64) },
      { retrievedAt: 'not a date' },
      { retrievedAt: '' },
      { retrievedAt: null },
    ];
    for (const mutation of mutations) {
      await writeFile(path.join(raw, 'source-metadata.json'), JSON.stringify({ ...accepted, source: { ...accepted.source, ...mutation } }));
      await assert.rejects(convert(root), /source identity|source metadata|retrieval date/);
      assert.equal(await readFile(path.join(output, 'snapshot.json'), 'utf8'), 'previous snapshot');
      assert.deepEqual(await readFile(path.join(raw, accepted.source.file)), bytes);
    }
    await writeFile(path.join(raw, 'source-metadata.json'), JSON.stringify(accepted));
    await convert(root);
    assert.deepEqual(JSON.parse(await readFile(path.join(output, 'snapshot.json'), 'utf8')), JSON.parse(await readFile(`public/data/${key}/snapshot.json`, 'utf8')));
  }
});
