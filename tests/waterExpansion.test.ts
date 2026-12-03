import assert from 'node:assert/strict';
import test from 'node:test';
import type { WaterExpansionDataset, WaterExpansionRecord } from '../src/types/waterExpansion';
import { filterWaterExpansionRecords, isCityTotal, isWaterExpansionDataset, validateWaterExpansionDataset, waterExpansionAreaLabel, waterExpansionCsv, waterExpansionSeries } from '../src/utils/waterExpansion';

const row = (period: string, raw: string, value: number | null, qualifier: WaterExpansionRecord['qualifier'] = 'exact'): WaterExpansionRecord => ({
  id: `row-${period}`, period, raw, value, qualifier, area: '內湖區', metric: 'conductivity', sourceFile: 'official.csv', sourceRow: 2,
});
function fixture(): WaterExpansionDataset {
  return {
    schemaVersion: '1.0.0', key: 'groundwater-quality',
    title: { zh: '地下水質', en: 'Groundwater quality' }, description: { zh: '季度資料', en: 'Quarterly data' }, notice: { zh: '非即時資料', en: 'Historical data' },
    publisher: '臺北市政府',
    sources: [{ datasetId: '39a1870f-5bd3-49e7-8058-19742b0a5aaa', title: 'Official groundwater monitoring', pageUrl: 'https://data.taipei/dataset/detail?id=39a1870f-5bd3-49e7-8058-19742b0a5aaa', resourceUrl: 'https://data.taipei/download', file: 'official.csv', sha256: 'a'.repeat(64), retrievedAt: '2026-12-03T00:00:00Z' }],
    metrics: [{ id: 'conductivity', label: { zh: '導電度', en: 'Conductivity' }, unit: 'μS/cm' }],
    records: [row('2026-Q1', '0', 0), row('2026-Q2', '<10', null, 'less_than'), row('2026-Q3', 'ND', null, 'not_detected'), row('2026-Q4', '', null, 'missing')],
    coverage: { firstPeriod: '2026-Q1', lastPeriod: '2026-Q3' }, issues: [],
  };
}

test('water expansion validates source lineage and rejects malformed, unsafe or censored numeric snapshots', () => {
  assert.equal(isWaterExpansionDataset(fixture(), 'groundwater-quality'), true);
  assert.equal(isWaterExpansionDataset(fixture(), 'leakage-rates'), false);
  for (const mutate of [
    (v: WaterExpansionDataset) => { v.sources[0].resourceUrl = 'javascript:alert(1)'; },
    (v: WaterExpansionDataset) => { v.sources[0].sha256 = 'unknown'; },
    (v: WaterExpansionDataset) => { v.records[0].sourceFile = 'not-an-admitted-source.csv'; },
    (v: WaterExpansionDataset) => { v.records[0].sourceRow = 0; },
    (v: WaterExpansionDataset) => { v.records[0].metric = 'unpublished-metric'; },
    (v: WaterExpansionDataset) => { v.records[0].value = NaN; },
    (v: WaterExpansionDataset) => { v.records[1].value = 10; },
    (v: WaterExpansionDataset) => { v.records.push({ ...v.records[0] }); },
    (v: WaterExpansionDataset) => { v.records[0].period = '2026-13'; },
  ]) {
    const invalid = fixture(); mutate(invalid);
    assert.equal(isWaterExpansionDataset(invalid, 'groundwater-quality'), false);
    assert.throws(() => validateWaterExpansionDataset(invalid, 'groundwater-quality'));
  }
});

test('filters retain qualifiers and exact zero without mixing areas, metrics or year scopes', () => {
  const data = fixture();
  data.records.push({ ...row('2025-Q1', '9', 9), id: 'older' }, { ...row('2026-Q1', '104.5', 104.5), id: 'different-area', area: '全市' });
  const selected = filterWaterExpansionRecords(data, { metric: 'conductivity', area: '內湖區', year: '2026', search: '' });
  assert.equal(selected.length, 4);
  assert.equal(selected[0].value, 0);
  assert.equal(selected[1].raw, '<10');
  assert.equal(filterWaterExpansionRecords(data, { metric: 'conductivity', area: '內湖區', year: '2026', search: 'Neihu' }).length, 4);
  assert.deepEqual(filterWaterExpansionRecords(data, { metric: 'conductivity', area: '全市', year: '2026', search: '104.5' }).map(r => r.value), [104.5]);
  assert.equal(filterWaterExpansionRecords(data, { metric: 'conductivity', area: '內湖區', year: '2026', search: 'absent' }).length, 0);
  assert.equal(data.records.length, 6);
});

test('trend series retains exact zero and inserts gaps for missing, censored and absent quarters', () => {
  assert.deepEqual(waterExpansionSeries(fixture().records), [
    { period: '2026-Q1', value: 0 }, { period: '2026-Q2', value: null }, { period: '2026-Q3', value: null }, { period: '2026-Q4', value: null },
  ]);
  assert.deepEqual(waterExpansionSeries([row('2025-Q4', '4', 4), row('2026-Q2', '6', 6)]), [
    { period: '2025-Q4', value: 4 }, { period: '2026-Q1', value: null }, { period: '2026-Q2', value: 6 },
  ]);
  assert.deepEqual(waterExpansionSeries([row('2024', '3', 3), row('2026', '2', 2)]), [{ period: '2024', value: 3 }, { period: '2025', value: null }, { period: '2026', value: 2 }]);
  assert.deepEqual(waterExpansionSeries([row('2026-01', '3', 3), row('2026-03', '2', 2)]), [{ period: '2026-01', value: 3 }, { period: '2026-02', value: null }, { period: '2026-03', value: 2 }]);
});

test('duplicate observations are excluded from trends instead of being averaged or selected', () => {
  const first = row('2026-Q1', '5', 5);
  assert.deepEqual(waterExpansionSeries([first, { ...first, id: 'duplicate', value: 15, raw: '15' }]), [{ period: '2026-Q1', value: null }]);
});

test('CSV preserves raw qualifiers and hashes with safe spreadsheet cells; city totals stay identifiable', () => {
  const data = fixture();
  data.records[0].area = '=HYPERLINK("bad")';
  const csv = waterExpansionCsv(data, data.records);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
  assert.ok(csv.includes('"<10","","less_than"'));
  assert.ok(csv.includes('"ND","","not_detected"'));
  assert.ok(csv.includes('a'.repeat(64)));
  assert.ok(csv.includes('"2026-Q4"'));
  assert.equal(isCityTotal('臺北市合計'), true);
  assert.equal(isCityTotal('大安區'), false);
  assert.equal(waterExpansionAreaLabel('全市', 'en'), 'Taipei city total');
  assert.equal(waterExpansionAreaLabel('內湖區', 'en'), 'Neihu District');
  assert.equal(waterExpansionAreaLabel('來源井址原文', 'en'), '來源井址原文');
});
