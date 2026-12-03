import { useEffect, useState } from 'react';
import type { Language } from './data/i18n';
import { localize as text } from './utils/presentation';

type SourceReport = {
  recordCount: number;
  periods: string[];
  issues: Array<{ file: string; message: string }>;
  sourceExclusions?: Array<{ title: string; error: string }>;
  incompletePeriods?: Array<{ period: string; dayCount: number; expectedDayCount: number }>;
};
const reportFiles = { waterQuality: 'conversion-report.json', hydromet: 'hydromet-conversion-report.json', operation: 'operation-conversion-report.json' };

export default function FeitsuiSourceNotice({ area, language }: { area: keyof typeof reportFiles; language: Language }) {
  const [report, setReport] = useState<SourceReport | null>(null);
  const [failed, setFailed] = useState(false);
  const url = `${import.meta.env.BASE_URL}data/${reportFiles[area]}`;
  useEffect(() => {
    const controller = new AbortController();
    setReport(null); setFailed(false);
    fetch(url, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Report unavailable');
      const value = await response.json() as SourceReport;
      if (!Array.isArray(value.periods) || !value.periods.every(item => typeof item === 'string') || !Array.isArray(value.issues) || !value.issues.every(item => item && typeof item.file === 'string' && typeof item.message === 'string') || !Number.isInteger(value.recordCount)) throw new Error('Invalid source report');
      if (!controller.signal.aborted) setReport(value);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [url]);
  if (!report) return failed ? <p className="notice-block" role="status">{text(language, '來源品質報告無法載入；請勿假設期間完整。', 'The source-quality report is unavailable; do not assume complete period coverage.')}</p> : null;
  const periods = [...report.periods].sort();
  const exclusions = report.sourceExclusions ?? [];
  const incomplete = report.incompletePeriods ?? [];
  return <section className="notice-block" data-feitsui-source={area}>
    <p>{text(language, '本機來源範圍：', 'Local source coverage: ')}{periods[0] ?? '—'} – {periods.at(-1) ?? '—'} · {periods.length} {text(language, '個公布月份', 'published months')} · {report.recordCount.toLocaleString()} {text(language, '筆紀錄。月份筆數不一定完整，請依實際日數與來源限制解讀。', 'records. Monthly records may be incomplete; use the actual day counts and source limitations.')}</p>
    {(exclusions.length > 0 || incomplete.length > 0 || report.issues.length > 0) && <details open>
      <summary>{text(language, '來源排除與不完整期間', 'Source exclusions and incomplete periods')}</summary>
      <p>{text(language, '日期衝突或錯誤期別不會自行更正、補值或視為完整月份；以下保留來源查核說明。', 'Conflicting dates and wrong-period rows are not corrected, filled or treated as complete months. Source audit details follow.')}</p>
      <ul>{exclusions.map((item, index) => <li key={`excluded-${index}`}>{item.title}: {item.error}</li>)}{incomplete.map(item => <li key={item.period}>{item.period}: {item.dayCount}/{item.expectedDayCount} {text(language, '日', 'days')}</li>)}{report.issues.map((item, index) => <li key={`issue-${index}`}>{item.file}: {item.message}</li>)}</ul>
    </details>}
    <a href={url} target="_blank" rel="noreferrer">{text(language, '檢視完整來源品質報告', 'View full source-quality report')}</a>
  </section>;
}
