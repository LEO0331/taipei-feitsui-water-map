import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Language } from './data/i18n';
import type { WaterExpansionDataset, WaterExpansionKey } from './types/waterExpansion';
import { localize as text } from './utils/presentation';
import { filterWaterExpansionRecords, isCityTotal, validateWaterExpansionDataset, waterExpansionAreaLabel, waterExpansionCsv, waterExpansionSeries } from './utils/waterExpansion';
import './waterExpansion.css';

const pageSize = 20;

export default function WaterExpansionPanel({ datasetKey, language }: { datasetKey: WaterExpansionKey; language: Language }) {
  const [dataset, setDataset] = useState<WaterExpansionDataset | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setDataset(null);
    setError(false);
    async function load() {
      const response = await fetch(`${import.meta.env.BASE_URL}data/${datasetKey}/snapshot.json`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contents = await response.text();
      if (contents.length > 12 * 1024 * 1024) throw new Error('Snapshot too large');
      const parsed = validateWaterExpansionDataset(JSON.parse(contents), datasetKey);
      if (!controller.signal.aborted) setDataset(parsed);
    }
    load().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [datasetKey, attempt]);

  if (error) return <section className="river-module water-expansion" role="alert"><p>{text(language, '無法載入或驗證資料快照，請重試。', 'The data snapshot could not be loaded or validated. Please retry.')}</p><button onClick={() => setAttempt(value => value + 1)}>{text(language, '重試', 'Retry')}</button></section>;
  if (!dataset || dataset.key !== datasetKey) return <p role="status">{text(language, '載入資料快照…', 'Loading data snapshot…')}</p>;
  return <DatasetContent key={datasetKey} dataset={dataset} language={language} />;
}

function DatasetContent({ dataset, language }: { dataset: WaterExpansionDataset; language: Language }) {
  const areas = useMemo(() => [...new Set(dataset.records.map(row => row.area))].sort(), [dataset]);
  const years = useMemo(() => [...new Set(dataset.records.map(row => row.period.slice(0, 4)))].sort().reverse(), [dataset]);
  const [metricId, setMetricId] = useState(() => dataset.key === 'sewer-connections'
    ? dataset.metrics.find(item => /普及率|coverage|connection.*rate/i.test(`${item.label.zh} ${item.label.en} ${item.id}`))?.id ?? dataset.metrics[0].id
    : dataset.metrics[0].id);
  const [area, setArea] = useState(() => areas.find(isCityTotal) ?? [...dataset.records].filter(row => row.qualifier === 'exact' || row.qualifier === 'less_than' || row.qualifier === 'not_detected').sort((a, b) => b.period.localeCompare(a.period) || a.area.localeCompare(b.area))[0]?.area ?? areas[0] ?? '');
  const [year, setYear] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const metric = dataset.metrics.find(item => item.id === metricId)!;
  const unit = language === 'zh' && metric.unit === 'households' ? '戶' : metric.unit;
  const filtered = useMemo(() => filterWaterExpansionRecords(dataset, { metric: metricId, area, year, search }), [dataset, metricId, area, year, search]);
  const series = useMemo(() => waterExpansionSeries(filtered), [filtered]);
  const exactCount = filtered.filter(row => row.qualifier === 'exact').length;
  const latestReported = [...filtered].reverse().find(row => row.qualifier === 'exact' || row.qualifier === 'less_than' || row.qualifier === 'not_detected');
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const selectedPage = Math.min(page, pageCount - 1);
  const visibleRows = filtered.slice(selectedPage * pageSize, (selectedPage + 1) * pageSize);
  const duplicatePeriods = new Set(filtered.filter((row, index) => index > 0 && row.period === filtered[index - 1].period).map(row => row.period)).size;
  const comparisonRows = useMemo(() => {
    if (dataset.key !== 'sewer-connections') return [];
    const candidates = filterWaterExpansionRecords(dataset, { metric: metricId, area: '', year, search }).filter(row => !isCityTotal(row.area));
    const period = candidates.at(-1)?.period;
    return candidates.filter(row => row.period === period).map(row => ({ area: row.area, value: row.qualifier === 'exact' ? row.value : null }));
  }, [dataset, metricId, year, search]);
  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([waterExpansionCsv(dataset, filtered)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${dataset.key}-filtered.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const qualify = (qualifier: string) => ({
    exact: text(language, '精確數值', 'Exact value'),
    less_than: text(language, '低於檢出限', 'Less than threshold'),
    not_detected: text(language, '未檢出', 'Not detected'),
    missing: text(language, '缺值', 'Missing'),
    unparsed: text(language, '未解析', 'Unparsed'),
  })[qualifier] ?? qualifier;
  const chartLabel = `${metric.label[language]}${unit ? ` (${unit})` : ''}`;

  return <section className="river-module water-expansion" data-water-expansion={dataset.key}>
    <div className="section-heading"><div><h2>{dataset.title[language]}</h2><p>{dataset.description[language]}</p></div></div>
    <p className="notice-block">{dataset.notice[language]}</p>
    <section className="filters river-filters" aria-label={text(language, '資料篩選', 'Data filters')}>
      <label><span>{text(language, '指標', 'Metric')}</span><select value={metricId} onChange={event => { setMetricId(event.target.value); setPage(0); }}>{dataset.metrics.map(item => <option key={item.id} value={item.id}>{item.label[language]}{item.unit ? ` (${language === 'zh' && item.unit === 'households' ? '戶' : item.unit})` : ''}</option>)}</select></label>
      <label><span>{text(language, '地區／井址', 'Area / well')}</span><select value={area} onChange={event => { setArea(event.target.value); setPage(0); }}>{areas.map(item => <option key={item} value={item}>{waterExpansionAreaLabel(item, language)}</option>)}</select></label>
      <label><span>{text(language, '年度', 'Year')}</span><select value={year} onChange={event => { setYear(event.target.value); setPage(0); }}><option value="all">{text(language, '全部', 'All')}</option>{years.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
      <label><span>{text(language, '搜尋紀錄', 'Search records')}</span><input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} /></label>
      <button onClick={exportCsv}>{text(language, '下載篩選 CSV', 'Download filtered CSV')}</button>
    </section>
    <section className="cards" aria-label={text(language, '篩選摘要', 'Filtered summary')}>
      {[
        [text(language, '選取地區／井址', 'Selected area / well'), waterExpansionAreaLabel(area, language) || '—'],
        [text(language, '篩選紀錄數', 'Filtered records'), String(filtered.length)],
        [text(language, '精確數值筆數', 'Exact-value records'), String(exactCount)],
        [text(language, '最新已報告期別', 'Latest reported period'), latestReported?.period ?? '—'],
        [text(language, '最新已報告原值', 'Latest reported raw value'), latestReported ? `${latestReported.raw || '—'}${unit ? ` ${unit}` : ''}` : '—'],
        [text(language, '已發布列範圍', 'Published row range'), filtered.length ? `${filtered[0].period} – ${filtered.at(-1)!.period}` : '—'],
      ].map(([label, value]) => <article className="card" key={label}><span>{label}</span><strong>{value}</strong></article>)}
    </section>
    <p className="notice-block">{text(language, '圖表僅繪製同地區、同指標的精確數值；未檢出、低於檢出限、缺值與未解析值保留在原始資料表，並在趨勢圖中留空。不跨地區平均或加總。', 'Charts use exact values for one area and metric. Non-detects, thresholds, missing and unparsed values remain in the raw table and appear as gaps in trends. Areas are not averaged or added together.')}{duplicatePeriods ? ` ${text(language, '重複期別不繪製：', 'Duplicate periods omitted from chart: ')}${duplicatePeriods}.` : ''}</p>
    {!filtered.length && <p role="status" className="notice">{text(language, '沒有符合篩選條件的紀錄。', 'No records match these filters.')}</p>}
    <section className="charts">
      <article className="chart-card"><h3>{series.length > 1 ? text(language, '選取地區／井址趨勢', 'Selected area / well trend') : text(language, '選取地區／井址數值', 'Selected area / well value')} · {waterExpansionAreaLabel(area, language)}</h3><p>{chartLabel}</p>
        {series.length ? <ResponsiveContainer width="100%" height={280}><LineChart data={series}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="period" minTickGap={24} /><YAxis domain={['auto', 'auto']} /><Tooltip formatter={value => [value, chartLabel]} /><Line dataKey="value" name={chartLabel} type="linear" stroke="#0f766e" strokeWidth={2} dot={series.length < 30} connectNulls={false} isAnimationActive={false} /></LineChart></ResponsiveContainer> : <p>{text(language, '無可顯示的期別。', 'No periods to display.')}</p>}
      </article>
      {dataset.key === 'sewer-connections' && <article className="chart-card"><h3>{text(language, '各行政區最新發布比較', 'Latest published district comparison')}</h3><p>{chartLabel} · {text(language, '套用指標、年度與搜尋；全市合計另列於地區篩選，不混入行政區比較。', 'Uses metric, year and search filters. The city total is available in the area selector and is excluded from this district comparison.')}</p>
        {comparisonRows.length ? <ResponsiveContainer width="100%" height={Math.max(280, comparisonRows.length * 32)}><BarChart data={comparisonRows.map(row => ({ ...row, area: waterExpansionAreaLabel(row.area, language).replace(' District', '') }))} layout="vertical" margin={{ left: 12, right: 20 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" /><YAxis type="category" dataKey="area" width={language === 'en' ? 104 : 72} /><Tooltip formatter={value => [value, chartLabel]} /><Bar dataKey="value" name={chartLabel} fill="#2563eb" isAnimationActive={false} /></BarChart></ResponsiveContainer> : <p>{text(language, '沒有符合條件的行政區資料。', 'No matching district records.')}</p>}
      </article>}
    </section>
    <section className="table-panel"><h3>{text(language, '來源紀錄', 'Source records')} · {chartLabel}</h3>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={text(language, '來源紀錄，可水平捲動', 'Source records, horizontally scrollable')}><table><thead><tr>{[text(language, '期別', 'Period'), text(language, '地區／井址', 'Area / well'), text(language, '原始值', 'Raw value'), text(language, '數值狀態', 'Value status'), text(language, '單位', 'Unit'), text(language, '來源檔案', 'Source file'), text(language, '來源列', 'Source row')].map(item => <th key={item} scope="col">{item}</th>)}</tr></thead><tbody>{visibleRows.map(row => <tr key={row.id}><td>{row.period}</td><td>{row.area}</td><td>{row.raw || '—'}</td><td>{qualify(row.qualifier)}</td><td>{unit || '—'}</td><td>{row.sourceFile}</td><td>{row.sourceRow}</td></tr>)}</tbody></table></div>
      <div className="pagination"><button disabled={selectedPage === 0} onClick={() => setPage(selectedPage - 1)}>{text(language, '上一頁', 'Previous')}</button><span aria-live="polite">{selectedPage + 1} / {pageCount}</span><button disabled={selectedPage + 1 >= pageCount} onClick={() => setPage(selectedPage + 1)}>{text(language, '下一頁', 'Next')}</button></div>
    </section>
    <section className="notice-block"><h3>{text(language, '來源與資料範圍', 'Sources and coverage')}</h3><p>{text(language, '提供機關：', 'Publisher: ')}{dataset.publisher}</p><p>{text(language, '快照涵蓋期別：', 'Snapshot coverage: ')}{dataset.coverage.firstPeriod} – {dataset.coverage.lastPeriod}</p><p>{text(language, '期別為來源年度、月份或季度，並非推定採樣日期。本頁為靜態歷史快照，不提供即時水情或飲用安全判定；未提供已驗證座標，因此不繪製地圖點位。', 'Periods retain the source year, month or quarter; sample dates are not inferred. This static historical snapshot does not provide current water conditions or drinking-safety determinations. Map markers are unavailable without verified coordinates.')}</p>
      <details><summary>{text(language, '檢視來源版本與下載連結', 'View source editions and download links')} ({dataset.sources.length})</summary><div className="source-provenance">{dataset.sources.map(source => <article key={`${source.file}-${source.sha256}`}><p><a href={source.pageUrl} target="_blank" rel="noreferrer">{source.title}</a> · <a href={source.resourceUrl} target="_blank" rel="noreferrer">{text(language, '官方下載', 'Official download')}</a></p><p>{source.file} · {text(language, '擷取時間：', 'Retrieved: ')}{source.retrievedAt}{source.publishedAt ? ` · ${text(language, '發布時間：', 'Published: ')}${source.publishedAt}` : ''}</p><code>SHA-256: {source.sha256}</code></article>)}</div></details>
      <details><summary>{text(language, '資料品質與來源限制', 'Data quality and source limitations')} ({dataset.issues.length})</summary>{dataset.issues.length ? <ul className="data-issues">{dataset.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul> : <p>{text(language, '未記錄額外轉換問題。', 'No additional conversion issues recorded.')}</p>}</details>
    </section>
  </section>;
}
