import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { discoverFeitsuiResources, feitsuiPeriod, refreshFeitsuiResources, validateFeitsuiRows } from '../scripts/feitsuiResourceRefresh';

const weatherRow = (date: string) => ({ '日期':date, '風速m/s':'0', '風向D':'東', '氣壓mb':'1000', '日輻射量cal/cm2':'50', '蒸發量mm':'-', '相對溼度%':'80', '最高溫度':'20', '最低溫度':'10', '平均溫度':'15' });
test('Feitsui discovery binds resource object, catalogue path and monthly title without arbitrary UUID scanning', () => {
  const id = 'f5f6d8fc-8663-4a25-b1c5-a077366a966d';
  const values = [{rid:1,url:2,name:3,last_modified:4},id,`/api/dataset/d58d2528-a453-4ffc-b231-fd3f4ef24b34/resource/${id}/download`,'翡翠水庫氣象站氣象月報表11510','2026-11-16'];
  const html = `<script id="__NUXT_DATA__">${JSON.stringify(values)}</script><p>00000000-0000-0000-0000-000000000000</p>`;
  assert.deepEqual(discoverFeitsuiResources(html, 'hydromet').map(item=>[item.id,item.period]),[[id,'2026-10']]);
  assert.throws(()=>discoverFeitsuiResources(html,'operation'),/No dataset-bound/);
  assert.equal(feitsuiPeriod('翡翠水庫氣象站氣象月報表10905 '),'2020-05');
  assert.equal(feitsuiPeriod('115年13月翡翠水庫運轉資料'),null);
});
test('failed Feitsui forced refresh preserves the previous accepted source bytes and metadata entry', async () => {
  const root=await mkdtemp(path.join(os.tmpdir(),'feitsui-refresh-'));
  const id='f5f6d8fc-8663-4a25-b1c5-a077366a966d';
  const raw=path.join(root,'data/raw/feitsui-hydromet');
  const previous=JSON.stringify({result:{count:1,results:[weatherRow('2026/10/1')]}});
  const oldFetch=globalThis.fetch;
  try {
    await mkdir(raw,{recursive:true});
    await writeFile(path.join(raw,`${id}.json`),previous);
    const entry={id,file:`${id}.json`,title:'翡翠水庫氣象站氣象月報表11510'};
    await writeFile(path.join(raw,'resource-index.json'),JSON.stringify({resources:[entry]}));
    const values=[{rid:1,url:2,name:3},id,`/api/dataset/d58d2528-a453-4ffc-b231-fd3f4ef24b34/resource/${id}/download`,entry.title];
    globalThis.fetch=(async input=>new Response(String(input).includes('/dataset/detail?')?`<script id="__NUXT_DATA__">${JSON.stringify(values)}</script>`:JSON.stringify({result:{count:2,results:[weatherRow('2026/10/1'),weatherRow('2026/10/1')]}}))) as typeof fetch;
    await assert.rejects(refreshFeitsuiResources('hydromet',root,true),/refresh incomplete/);
    assert.equal(await readFile(path.join(raw,`${id}.json`),'utf8'),previous);
    const report=JSON.parse(await readFile(path.join(raw,'resource-index.json'),'utf8'));
    assert.deepEqual(report.resources,[entry]);
    assert.match(report.errors[0].error,/2026-10-01/);
  } finally { globalThis.fetch=oldFetch; await rm(root,{recursive:true,force:true}); }
});
test('water conversion uses official indexed period and excludes an alternate CSV copy without changing either raw source', async () => {
  const root=await mkdtemp(path.join(os.tmpdir(),'feitsui-selection-'));
  try {
    const raw=path.join(root,'data/raw/feitsui-water');
    await mkdir(raw,{recursive:true}); await mkdir(path.join(root,'public/data'),{recursive:true});
    await writeFile(path.join(root,'public/data/station-locations.json'),'[]');
    await writeFile(path.join(raw,'resource-index.json'),JSON.stringify({resources:[{file:'official.json',title:'115年3月翡翠水庫水質月報表'}]}));
    const original=JSON.stringify({resource:{title:'sample resource'},result:{results:[{'檢驗項目':'大壩上','濁度NTU':'<10'}]}});
    await writeFile(path.join(raw,'official.json'),original);
    await writeFile(path.join(raw,'115年3月翡翠水庫水質月報表.csv'),'檢驗項目,濁度NTU\n大壩上,999\n');
    const run=spawnSync(process.execPath,['--import',pathToFileURL(path.resolve('node_modules/tsx/dist/loader.mjs')).href,path.resolve('scripts/convertFeitsuiWaterQuality.ts')],{cwd:root,encoding:'utf8',windowsHide:true});
    assert.equal(run.status,0,run.stderr);
    const records=JSON.parse(await readFile(path.join(root,'public/data/water-quality-records.json'),'utf8'));
    assert.equal(records.length,1); assert.equal(records[0].period,'2026-03'); assert.equal(records[0].values.turbidityNTU.raw,'<10');
    assert.equal(await readFile(path.join(raw,'official.json'),'utf8'),original);
  } finally { await rm(root,{recursive:true,force:true}); }
});
test('Feitsui monthly admission permits entirely empty padding, keeps qualifiers and rejects undated measurements', () => {
  const row=weatherRow('2026/9/1');
  const blank=Object.fromEntries(Object.keys(row).map(key=>[key,'']));
  const rows=validateFeitsuiRows({result:{count:2,results:[row,blank]}},'hydromet','2026-09');
  assert.equal(rows[0]['風速m/s'],'0');
  assert.equal(rows[0]['蒸發量mm'],'-');
  assert.throws(()=>validateFeitsuiRows({result:{count:2,results:[row,{...blank,'風速m/s':'1'}]}},'hydromet','2026-09'),/Undated measurement/);
});
test('operation conversion corrects obsolete source labels from catalogue evidence and excludes inconsistent resources as a whole', async () => {
  const root=await mkdtemp(path.join(os.tmpdir(),'feitsui-operation-'));
  const operationRow=(date:string)=>({'日期':date,'翡翠水庫日平均水位/公尺':'160','有效容量':'200','集水區雨量':'0','進水量':'1,000','放流量合計':'900','進流量減放流量/立方公尺':'100','南勢溪流量/立方公尺':'20','南北勢溪合計原水量/立方公尺':'920'});
  try {
    const raw=path.join(root,'data/raw/feitsui-operation'); await mkdir(raw,{recursive:true});
    await writeFile(path.join(raw,'resource-index.json'),JSON.stringify({resources:[{file:'label.json',title:'111年4月翡翠水庫運轉資料'},{file:'bad.json',title:'115年4月翡翠水庫運轉資料'}]}));
    await writeFile(path.join(raw,'label.json'),JSON.stringify({resource:{title:'111年6月翡翠水庫運轉資料'},result:{count:2,results:[operationRow('4月1日'),operationRow('日平均')]}}));
    await writeFile(path.join(raw,'bad.json'),JSON.stringify({resource:{title:'115年4月翡翠水庫運轉資料'},result:{count:2,results:[operationRow('4月1日'),operationRow('3月31日')]}}));
    const run=spawnSync(process.execPath,['--import',pathToFileURL(path.resolve('node_modules/tsx/dist/loader.mjs')).href,path.resolve('scripts/convertFeitsuiOperation.ts')],{cwd:root,encoding:'utf8',windowsHide:true});
    assert.equal(run.status,0,run.stderr);
    const records=JSON.parse(await readFile(path.join(root,'public/data/operation-daily-records.json'),'utf8'));
    assert.equal(records.length,1); assert.equal(records[0].date,'2022-04-01'); assert.equal(records[0].values.catchmentAverageRainfallMm.value,0);
    const report=JSON.parse(await readFile(path.join(root,'public/data/operation-conversion-report.json'),'utf8'));
    assert.equal(report.sourceExclusions.length,1); assert.match(report.sourceExclusions[0].error,/2026-03-31/);
    assert.deepEqual(report.periods,['2022-04']);
  } finally { await rm(root,{recursive:true,force:true}); }
});
test('Feitsui monthly admission rejects duplicate dates, period mismatch, impossible dates and truncated responses', () => {
  for(const dates of [['2026/9/1','2026/9/1'],['2026/9/1','2026/10/2'],['2026/9/1','2026/9/31']]) {
    assert.throws(()=>validateFeitsuiRows({result:{count:2,results:dates.map(weatherRow)}},'hydromet','2026-09'),/Monthly dates/);
  }
  assert.throws(()=>validateFeitsuiRows({result:{count:31,results:[weatherRow('2026/9/1')]}},'hydromet','2026-09'),/Incomplete/);
  assert.throws(()=>validateFeitsuiRows({result:{count:1,results:[{'日期':'2026/9/1'}]}},'hydromet','2026-09'),/schema/);
});
