import { lazy, Suspense, useEffect, useMemo, useRef, useState, Component, type ReactNode } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  groupLabels,
  hydrometParameterLabels,
  hydrometParameterUnits,
  operationParameterLabels,
  operationParameterUnits,
  parameterLabels,
  parameterUnits,
  translations,
  type Language,
} from './data/i18n';
import type { HydrometDailyRecord, HydrometMonthlySummary, HydrometParameterKey } from './types/hydromet';
import type { OperationDailyRecord, OperationMonthlySummary, OperationParameterKey } from './types/operation';
import { spreadsheetCsvCell } from './utils/csvExport';
import type {
  Filters,
  StationGroup,
  StationLocation,
  WaterQualityParameterKey,
  WaterQualityRecord,
  WaterQualitySummary,
  WaterQualityValue,
} from './types/waterQuality';
import {
  aggregateStationComparison,
  filterRecords,
  getLatestPeriod,
  parameterKeys,
  stationGroupOrder,
} from './utils/waterQuality';
import {
  averageWaterQualityParameter,
  hydrometParameterKeys,
} from './utils/hydromet';
import {
  joinMonitoringDataByPeriod,
  operationParameterKeys,
} from './utils/operation';
const RiverWaterQualityPanel = lazy(() => import('./RiverWaterQualityPanel'));
import type { RiverStationLocation, RiverWaterQualityRecord, RiverWaterQualitySummary } from './types/riverWaterQuality';
const PumpingStationsPanel = lazy(() => import('./PumpingStationsPanel'));
import type { PumpingStation, PumpingStationSummary } from './types/pumpingStations';
const SedimentationBasinsPanel = lazy(() => import('./SedimentationBasinsPanel'));
import type { SedimentationBasinFacilityRecord, SedimentationBasinFacilitySummary } from './types/sedimentationBasins';
const TwcSupportPanel = lazy(() => import('./TwcSupportPanel'));
import type { TaipeiWaterSupportTwcMonthlyRecord, TaipeiWaterSupportTwcSummary } from './types/twcSupport';
const ParkWaterSafetyPanel = lazy(() => import('./ParkWaterSafetyPanel'));
import type { ParkWaterSafetyEquipmentRecord, ParkWaterSafetyEquipmentSummary } from './types/parkWaterSafety';
const ClearWaterQualityPanel = lazy(() => import('./ClearWaterQualityPanel'));
import type { TreatmentPlantClearWaterQualityRecord, TreatmentPlantClearWaterQualitySummary } from './types/clearWaterQuality';
const TapWaterBusinessPanel = lazy(() => import('./TapWaterBusinessPanel'));
import type { TapWaterBusinessKeyMetricRecord, TapWaterBusinessKeyMetricSummary } from './types/tapWaterBusiness';
const CarlsonTrophicStateIndexPanel = lazy(() => import('./CarlsonTrophicStateIndexPanel'));
import type { CarlsonTrophicStateIndexRecord, CarlsonTrophicStateIndexSummary } from './types/carlsonTrophicStateIndex';
const ReservoirSedimentationSurveysPanel = lazy(() => import('./ReservoirSedimentationSurveysPanel'));
import type { ReservoirSedimentationSurveyRecord, ReservoirSedimentationSurveySummary } from './types/reservoirSedimentationSurvey';
const StormMachineryPanel = lazy(() => import('./StormMachineryPanel'));
import type { StormMachineryDeploymentSite, StormMachinerySummary } from './types/stormMachinery';
const RiverEcologyPanel = lazy(() => import('./RiverEcologyPanel'));
import type { RiverEcologyRecord, RiverEcologySummary } from './types/riverEcology';
const AmphibianEcologyPanel = lazy(() => import('./AmphibianEcologyPanel'));
import type { AmphibianObservation, AmphibianSummary } from './types/amphibianEcology';
const ButterflyEcologyPanel = lazy(() => import('./ButterflyEcologyPanel'));
import type { ButterflyObservation, ButterflySummary } from './types/butterflyEcology';
const DragonflyEcologyPanel = lazy(() => import('./DragonflyEcologyPanel'));
import type { DragonflyObservation, DragonflySummary } from './types/dragonflyEcology';

const CivicExplorer = lazy(() => import('./CivicExplorer'));

const PreparednessDecisionPanel = lazy(() => import('./PreparednessDecisionPanel'));
const RiverWaterPolicyDashboard = lazy(() => import('./RiverWaterPolicyDashboard'));
const WaterExpansionPanel = lazy(() => import('./WaterExpansionPanel'));

import { getNavigationCategories, isWaterExpansionTab, tabFromHash, type MonitoringTab } from './navigation';
import { formatNumber } from './utils/presentation';
import FeitsuiSourceNotice from './FeitsuiSourceNotice';
type TableMode = 'waterRecords' | 'hydrometDaily' | 'operationDaily' | 'waterSummary' | 'hydrometSummary' | 'operationSummary';
type DayTypeFilter = 'all' | 'weekday' | 'weekend';

const mapCenter: [number, number] = [24.91, 121.58];
const importantParameters: WaterQualityParameterKey[] = [
  'waterDepthM',
  'transparencyM',
  'waterTemperatureC',
  'turbidityNTU',
  'pH',
  'dissolvedOxygenMgL',
  'totalPhosphorusUgL',
  'chlorophyllAUgL',
  'algaeCellsPerML',
];

const markerIcon = L.divIcon({
  className: 'station-marker',
  html: '<span></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const dataUrl = (fileName: string) => `${import.meta.env.BASE_URL}data/${fileName}`;
const text = (language: Language, zh: string, en: string) => language === 'zh' ? zh : en;

type TrendPoint = {
  period: string;
  value: number;
};

type HydrometTrendPoint = {
  date: string;
  value: number | null;
  max?: number | null;
  min?: number | null;
};

function readSavedLanguage(): Language {
  try {
    const saved = localStorage.getItem('language');
    return saved === 'en' || saved === 'zh' ? saved : 'zh';
  } catch {
    return 'zh';
  }
}

function saveLanguage(language: Language) {
  try {
    localStorage.setItem('language', language);
  } catch {
    // Language persistence is optional; keep the UI usable when storage is blocked.
  }
}

function formatValue(value: WaterQualityValue, unit = '') {
  if (value.qualifier === 'not_detected') return 'ND';
  if (value.qualifier === 'missing') return '-';
  if (value.qualifier === 'less_than') return `<${value.value}${unit ? ` ${unit}` : ''}`;
  return value.value === null ? '-' : `${value.value}${unit ? ` ${unit}` : ''}`;
}

function buildMonthlyAverageSeries(
  records: WaterQualityRecord[],
  parameter: WaterQualityParameterKey,
): TrendPoint[] {
  const grouped = new Map<string, number[]>();
  for (const record of records) {
    const value = record.values[parameter].value;
    if (value === null) continue;
    if (!grouped.has(record.period)) grouped.set(record.period, []);
    grouped.get(record.period)!.push(value);
  }

  return [...grouped.entries()]
    .sort(([periodA], [periodB]) => periodA.localeCompare(periodB))
    .map(([period, values]) => ({
      period,
      value: values.reduce((sum, value) => sum + value, 0) / values.length,
    }));
}

function LanguageToggle({ language, setLanguage }: { language: Language; setLanguage: (language: Language) => void }) {
  return (
    <div className="segmented" aria-label="Language">
      <button className={language === 'zh' ? 'active' : ''} onClick={() => setLanguage('zh')}>中文</button>
      <button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>English</button>
    </div>
  );
}

function MonitoringTabs({
  activeTab,
  setActiveTab,
  language,
  explorerAction,
}: {
  activeTab: MonitoringTab;
  setActiveTab: (tab: MonitoringTab) => void;
  language: Language;
  explorerAction: ReactNode;
}) {
  const categories = getNavigationCategories(language);
  const current = categories.find((category) => category.tabs.some((tab) => tab.id === activeTab)) ?? categories[0];
  return (
    <nav className="module-navigation" aria-label={text(language, '資料模組導覽', 'Data module navigation')}>
      <div className="category-tabs" role="tablist" aria-label={text(language, '資料類別', 'Data categories')}>
        {categories.map((category) => <button key={category.id} className={category.id === current.id ? 'active' : ''} onClick={() => setActiveTab(category.tabs[0].id)}>{category.label}</button>)}
      </div>
      <div className="module-tabs" role="tablist" aria-label={current.label}>
      {current.tabs.map((tab) => (
        <button
          key={tab.id}
          className={activeTab === tab.id ? 'active' : ''}
          onClick={() => setActiveTab(tab.id)}
        >
          {tab.label}
        </button>
      ))}
      </div>
      {explorerAction}
      <details className="module-browser"><summary>{text(language, '瀏覽全部資料模組', 'Browse all data modules')}</summary><div>{categories.map((category) => <section key={category.id}><strong>{category.label}</strong>{category.tabs.map((tab) => <button key={tab.id} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}</section>)}</div></details>
    </nav>
  );
}

function FilterPanel({
  filters,
  setFilters,
  language,
  periods,
  stations,
}: {
  filters: Filters;
  setFilters: (filters: Filters) => void;
  language: Language;
  periods: string[];
  stations: string[];
}) {
  const t = translations[language];
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters({ ...filters, [key]: value });
  return (
    <section className="filters" aria-label="Filters">
      <label>
        <span>{t.period}</span>
        <select value={filters.period} onChange={(event) => update('period', event.target.value)}>
          {periods.map((period) => <option key={period} value={period}>{period}</option>)}
        </select>
      </label>
      <label>
        <span>{t.stationGroup}</span>
        <select value={filters.stationGroup} onChange={(event) => update('stationGroup', event.target.value as Filters['stationGroup'])}>
          {(['all', ...stationGroupOrder] as Array<StationGroup | 'all'>).map((group) => (
            <option key={group} value={group}>{groupLabels[language][group]}</option>
          ))}
        </select>
      </label>
      <label>
        <span>{t.station}</span>
        <select value={filters.stationName} onChange={(event) => update('stationName', event.target.value)}>
          <option value="all">{t.all}</option>
          {stations.map((station) => <option key={station} value={station}>{station}</option>)}
        </select>
      </label>
      <label>
        <span>{t.parameter}</span>
        <select value={filters.parameter} onChange={(event) => update('parameter', event.target.value as WaterQualityParameterKey)}>
          {parameterKeys.map((parameter) => <option key={parameter} value={parameter}>{parameterLabels[language][parameter]}</option>)}
        </select>
      </label>
      <label className="search-field">
        <span>{t.searchPlaceholder}</span>
        <input
          value={filters.search}
          onChange={(event) => update('search', event.target.value)}
          placeholder={t.searchPlaceholder}
        />
      </label>
    </section>
  );
}

function StationPopup({
  record,
  language,
  onSelect,
}: {
  record: WaterQualityRecord;
  language: Language;
  onSelect: (stationName: string) => void;
}) {
  const t = translations[language];
  return (
    <div className="popup">
      <strong>{record.stationName}</strong>
      <dl>
        <dt>{language === 'zh' ? '測站' : 'Station'}</dt><dd>{record.stationName}</dd>
        <dt>{language === 'zh' ? '站點類型' : 'Station type'}</dt><dd>{groupLabels[language][record.stationGroup]}</dd>
        <dt>{language === 'zh' ? '最新月份' : 'Latest month'}</dt><dd>{record.period}</dd>
        {importantParameters.map((parameter) => (
          <div key={parameter}>
            <dt>{parameterLabels[language][parameter]}</dt>
            <dd>{formatValue(record.values[parameter], parameterUnits[parameter])}</dd>
          </div>
        ))}
      </dl>
      <button onClick={() => onSelect(record.stationName)}>{t.viewTrend}</button>
    </div>
  );
}

function WaterQualityMap({
  records,
  stationLocations,
  language,
  setSelectedStation,
}: {
  records: WaterQualityRecord[];
  stationLocations: StationLocation[];
  language: Language;
  setSelectedStation: (station: string) => void;
}) {
  const t = translations[language];
  const locationByStation = new Map(stationLocations.map((location) => [location.stationName, location]));
  const markerRecords = records.filter((record) => {
    const location = locationByStation.get(record.stationName);
    return !record.isSummaryRow && location?.coordinateStatus === 'verified' && location.latitude && location.longitude;
  });

  return (
    <section className="map-panel" aria-label={t.map}>
      <div className="section-heading">
        <h2>{t.map}</h2>
        <p>{t.missingCoordinatesNotice}</p>
      </div>
      <MapContainer center={mapCenter} zoom={12} scrollWheelZoom={false} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {markerRecords.map((record) => {
          const location = locationByStation.get(record.stationName)!;
          return (
            <Marker key={record.id} position={[location.latitude!, location.longitude!]} icon={markerIcon}>
              <Popup>
                <StationPopup record={record} language={language} onSelect={setSelectedStation} />
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      {!markerRecords.length && <p className="empty-map">{t.noVerifiedMarkers}</p>}
    </section>
  );
}

function UnmappedStationsList({
  records,
  stationLocations,
  language,
}: {
  records: WaterQualityRecord[];
  stationLocations: StationLocation[];
  language: Language;
}) {
  const t = translations[language];
  const locationByStation = new Map(stationLocations.map((location) => [location.stationName, location]));
  const stations = [...new Set(records.filter((record) => !record.isSummaryRow).map((record) => record.stationName))]
    .filter((station) => locationByStation.get(station)?.coordinateStatus !== 'verified');

  return (
    <section className="unmapped">
      <h2>{t.unmappedStations}</h2>
      <p>{t.missingCoordinatesNotice}</p>
      <ul>
        {stations.map((station) => {
          const location = locationByStation.get(station);
          return (
            <li key={station}>
              <span>{station}</span>
              <small>{groupLabels[language][location?.stationGroup ?? 'unknown']} · {location?.coordinateStatus ?? 'missing'}</small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MiniLineChart({ data, parameter, language }: { data: WaterQualityRecord[]; parameter: WaterQualityParameterKey; language: Language }) {
  const chartData = data.map((record) => ({
    period: record.period,
    value: record.values[parameter].value,
    stationName: record.stationName,
  }));
  if (new Set(chartData.map((point) => point.period)).size <= 1) {
    return <p className="notice">{translations[language].oneMonthTrendNotice}</p>;
  }
  return (
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="period" />
        <YAxis />
        <Tooltip />
        <Line type="monotone" dataKey="value" stroke="#0f766e" strokeWidth={2} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

function SelectedStationPanel({
  selectedStation,
  records,
  parameter,
  language,
}: {
  selectedStation: string;
  records: WaterQualityRecord[];
  parameter: WaterQualityParameterKey;
  language: Language;
}) {
  const t = translations[language];
  const stationRecords = records.filter((record) => record.stationName === selectedStation).sort((a, b) => a.period.localeCompare(b.period));
  const latest = stationRecords.at(-1);
  if (!latest) return null;
  return (
    <section className="selected-panel">
      <div className="section-heading">
        <h2>{selectedStation}</h2>
        <p>{t.latestValues} · {latest.period}</p>
      </div>
      <div className="value-grid">
        {importantParameters.map((item) => (
          <div key={item}>
            <span>{parameterLabels[language][item]}</span>
            <strong>{formatValue(latest.values[item], parameterUnits[item])}</strong>
          </div>
        ))}
      </div>
      <h3>{parameterLabels[language][parameter]}</h3>
      <MiniLineChart data={stationRecords} parameter={parameter} language={language} />
    </section>
  );
}

function SummaryCards({ summary, language }: { summary: WaterQualitySummary; language: Language }) {
  const cards = language === 'zh'
    ? [
        ['最新月份', summary.summaryCards.latestPeriod],
        ['最新月份測站數', summary.summaryCards.latestStationCount],
        ['水庫表水平均濁度', summary.summaryCards.surfaceAverageTurbidity],
        ['水庫表水平均酸鹼值', summary.summaryCards.surfaceAveragePH],
        ['水庫表水平均溶氧量', summary.summaryCards.surfaceAverageDissolvedOxygen],
        ['藻類數最高測站', summary.summaryCards.highestAlgaeStation],
        ['總磷最高測站', summary.summaryCards.highestTotalPhosphorusStation],
        ['透明度最低測站', summary.summaryCards.lowestTransparencyStation],
      ]
    : [
        ['Latest month', summary.summaryCards.latestPeriod],
        ['Stations in latest month', summary.summaryCards.latestStationCount],
        ['Reservoir surface avg. turbidity', summary.summaryCards.surfaceAverageTurbidity],
        ['Reservoir surface avg. pH', summary.summaryCards.surfaceAveragePH],
        ['Reservoir surface avg. dissolved oxygen', summary.summaryCards.surfaceAverageDissolvedOxygen],
        ['Highest algae count station', summary.summaryCards.highestAlgaeStation],
        ['Highest total phosphorus station', summary.summaryCards.highestTotalPhosphorusStation],
        ['Lowest transparency station', summary.summaryCards.lowestTransparencyStation],
      ];
  return (
    <div className="summary-grid">
      {cards.map(([label, value]) => (
        <div className="summary-card" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function StationComparisonChart({
  records,
  period,
  parameter,
  language,
}: {
  records: WaterQualityRecord[];
  period: string;
  parameter: WaterQualityParameterKey;
  language: Language;
}) {
  const data = aggregateStationComparison(records, period, parameter).filter((point) => point.value !== null);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="stationName" interval={0} angle={-35} textAnchor="end" height={72} />
        <YAxis />
        <Tooltip />
        <Bar dataKey="value" fill="#0f766e" name={parameterLabels[language][parameter]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function ParameterSeriesChart({
  records,
  parameter,
  language,
  title,
}: {
  records: WaterQualityRecord[];
  parameter: WaterQualityParameterKey;
  language: Language;
  title: string;
}) {
  const data = buildMonthlyAverageSeries(records, parameter);
  return (
    <section className="chart-block">
      <h3>{title}</h3>
      {data.length <= 1 ? (
        <p className="notice">{translations[language].oneMonthTrendNotice}</p>
      ) : (
        <ResponsiveContainer width="100%" height={230}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="period" />
            <YAxis />
            <Tooltip />
            <Line type="monotone" dataKey="value" stroke="#0f766e" strokeWidth={2} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      )}
    </section>
  );
}

function DamDepthProfileChart({ records, period, language }: { records: WaterQualityRecord[]; period: string; language: Language }) {
  const data = ['大壩上', '大壩中', '大壩下'].map((stationName) => {
    const record = records.find((item) => item.period === period && item.stationName === stationName);
    return {
      stationName,
      depth: record?.values.waterDepthM.value ?? null,
      temperature: record?.values.waterTemperatureC.value ?? null,
      oxygen: record?.values.dissolvedOxygenMgL.value ?? null,
    };
  });
  return (
    <section className="chart-block">
      <h3>{language === 'zh' ? '大壩剖面' : 'Dam-depth profile'}</h3>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="stationName" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="depth" fill="#0f766e" name={parameterLabels[language].waterDepthM} />
          <Bar dataKey="temperature" fill="#f59e0b" name={parameterLabels[language].waterTemperatureC} />
          <Bar dataKey="oxygen" fill="#2563eb" name={parameterLabels[language].dissolvedOxygenMgL} />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}

function Dashboard({
  records,
  summary,
  filters,
  language,
}: {
  records: WaterQualityRecord[];
  summary: WaterQualitySummary;
  filters: Filters;
  language: Language;
}) {
  const t = translations[language];
  const surfaceAverage = records.filter((record) => record.stationName === '表水平均值');
  const trendCharts: Array<{ parameter: WaterQualityParameterKey; title: string }> = [
    {
      parameter: filters.parameter,
      title: language === 'zh' ? '表水平均值趨勢' : 'Reservoir-surface average trend',
    },
    {
      parameter: 'algaeCellsPerML',
      title: language === 'zh' ? '藻類數趨勢' : 'Algae count trend',
    },
    {
      parameter: 'totalPhosphorusUgL',
      title: language === 'zh' ? '總磷趨勢' : 'Total phosphorus trend',
    },
    {
      parameter: 'dissolvedOxygenMgL',
      title: language === 'zh' ? '溶氧量趨勢' : 'Dissolved oxygen trend',
    },
    {
      parameter: 'pH',
      title: language === 'zh' ? '酸鹼值趨勢' : 'pH trend',
    },
  ];
  return (
    <section className="dashboard">
      <div className="section-heading">
        <h2>{t.dashboard}</h2>
        <p>{t.dataDisclaimer}</p>
      </div>
      <SummaryCards summary={summary} language={language} />
      <div className="charts">
        <section className="chart-block wide">
          <h3>{t.stationComparison} · {parameterLabels[language][filters.parameter]}</h3>
          <StationComparisonChart records={records} period={filters.period} parameter={filters.parameter} language={language} />
        </section>
        <DamDepthProfileChart records={records} period={filters.period} language={language} />
        {trendCharts.map((chart, index) => (
          <ParameterSeriesChart
            key={`${chart.parameter}-${chart.title}`}
            records={index === 0 ? surfaceAverage : records}
            parameter={chart.parameter}
            language={language}
            title={chart.title}
          />
        ))}
      </div>
    </section>
  );
}

function HydrometSummaryCards({
  summaries,
  language,
}: {
  summaries: HydrometMonthlySummary[];
  language: Language;
}) {
  const t = translations[language];
  const latest = summaries.at(-1);
  const cards = [
    [t.latestMonth, latest?.period ?? '-'],
    [t.avgTemperature, formatNumber(latest?.avgTemperatureC, '℃')],
    [t.relativeHumidity, formatNumber(latest?.avgRelativeHumidityPercent, '%')],
    [t.totalEvaporation, formatNumber(latest?.totalEvaporationMm, 'mm')],
    [t.totalSolarRadiation, formatNumber(latest?.totalSolarRadiationCalCm2, 'cal/cm2')],
    [t.dominantWindDirection, latest?.dominantWindDirection ?? '-'],
    [t.windSpeed, formatNumber(latest?.avgWindSpeedMS, 'm/s')],
    [t.airPressure, formatNumber(latest?.avgAirPressureMb, 'mb')],
  ];
  return (
    <div className="summary-grid">
      {cards.map(([label, value]) => (
        <div className="summary-card" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function HydrometParameterChart({
  title,
  data,
  dataKey,
  color = '#0f766e',
}: {
  title: string;
  data: HydrometTrendPoint[];
  dataKey: keyof HydrometTrendPoint;
  color?: string;
}) {
  return (
    <section className="chart-block">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function TemperatureBandChart({ records, language }: { records: HydrometDailyRecord[]; language: Language }) {
  const data = records.map((record) => ({
    date: record.date.slice(5),
    max: record.values.maxTemperatureC.value,
    min: record.values.minTemperatureC.value,
  }));
  return (
    <section className="chart-block">
      <h3>{translations[language].dailyTemperatureTrend}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Line type="monotone" dataKey="max" stroke="#b7791f" strokeWidth={2} connectNulls />
          <Line type="monotone" dataKey="min" stroke="#2563eb" strokeWidth={2} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function WindDirectionChart({ records, language }: { records: HydrometDailyRecord[]; language: Language }) {
  const counts = new Map<string, number>();
  for (const record of records) {
    if (record.windDirection) counts.set(record.windDirection, (counts.get(record.windDirection) ?? 0) + 1);
  }
  const data = [...counts.entries()].map(([direction, count]) => ({ direction, count }));
  return (
    <section className="chart-block">
      <h3>{translations[language].windDirectionDistribution}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="direction" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="count" fill="#0f766e" />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}

function MonthlyHydrometTrend({
  summaries,
  language,
  dataKey,
  title,
}: {
  summaries: HydrometMonthlySummary[];
  language: Language;
  dataKey: keyof HydrometMonthlySummary;
  title: string;
}) {
  if (summaries.length <= 1) return <p className="notice">{translations[language].oneMonthTrendNotice}</p>;
  return (
    <section className="chart-block">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={summaries}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="period" />
          <YAxis />
          <Tooltip />
          <Line type="monotone" dataKey={dataKey} stroke="#0f766e" strokeWidth={2} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function HydrometDashboard({
  records,
  summaries,
  period,
  language,
}: {
  records: HydrometDailyRecord[];
  summaries: HydrometMonthlySummary[];
  period: string;
  language: Language;
}) {
  const t = translations[language];
  const dailyRecords = records.filter((record) => record.period === period);
  const point = (record: HydrometDailyRecord, key: keyof HydrometDailyRecord['values']) => ({
    date: record.date.slice(5),
    value: record.values[key].value,
  });
  return (
    <section className="dashboard">
      <div className="section-heading">
        <h2>{t.hydromet}</h2>
        <p>{t.weatherStationCoordinateNotice}</p>
      </div>
      <HydrometSummaryCards summaries={summaries} language={language} />
      <div className="charts">
        <HydrometParameterChart title={t.avgTemperature} data={dailyRecords.map((record) => point(record, 'avgTemperatureC'))} dataKey="value" />
        <TemperatureBandChart records={dailyRecords} language={language} />
        <HydrometParameterChart title={t.dailyHumidityTrend} data={dailyRecords.map((record) => point(record, 'relativeHumidityPercent'))} dataKey="value" color="#2563eb" />
        <HydrometParameterChart title={t.dailyEvaporationTrend} data={dailyRecords.map((record) => point(record, 'evaporationMm'))} dataKey="value" color="#b7791f" />
        <HydrometParameterChart title={t.dailySolarRadiationTrend} data={dailyRecords.map((record) => point(record, 'solarRadiationCalCm2'))} dataKey="value" />
        <HydrometParameterChart title={t.dailyWindSpeedTrend} data={dailyRecords.map((record) => point(record, 'windSpeedMS'))} dataKey="value" color="#2563eb" />
        <WindDirectionChart records={dailyRecords} language={language} />
        <MonthlyHydrometTrend summaries={summaries} language={language} dataKey="avgTemperatureC" title={language === 'zh' ? '每月平均溫度趨勢' : 'Monthly average temperature trend'} />
        <MonthlyHydrometTrend summaries={summaries} language={language} dataKey="totalEvaporationMm" title={language === 'zh' ? '每月蒸發量趨勢' : 'Monthly evaporation trend'} />
        <MonthlyHydrometTrend summaries={summaries} language={language} dataKey="totalSolarRadiationCalCm2" title={language === 'zh' ? '每月日輻射量趨勢' : 'Monthly solar radiation trend'} />
      </div>
    </section>
  );
}

function OperationSummaryCards({
  summaries,
  records,
  period,
  language,
}: {
  summaries: OperationMonthlySummary[];
  records: OperationDailyRecord[];
  period: string;
  language: Language;
}) {
  const t = translations[language];
  const latest = summaries.at(-1);
  const selected = summaries.find((summary) => summary.period === period) ?? latest;
  const highestRainfall = records.reduce<number | null>((current, record) => {
    const value = record.values.catchmentAverageRainfallMm.value;
    if (value === null) return current;
    return current === null ? value : Math.max(current, value);
  }, null);
  const cards = [
    [t.latestMonth, latest?.period ?? '-'],
    [t.avgWaterLevel, formatNumber(selected?.avgWaterLevelM, 'm')],
    [t.effectiveStorage, formatNumber(selected?.avgEffectiveStorageMillionM3, language === 'zh' ? '百萬立方公尺' : 'million m3')],
    [t.totalRainfall, formatNumber(selected?.totalCatchmentRainfallMm, 'mm')],
    [t.totalInflow, formatNumber(selected?.totalReservoirInflowM3, language === 'zh' ? '立方公尺' : 'm3', 0)],
    [t.totalOutflow, formatNumber(selected?.totalReservoirOutflowM3, language === 'zh' ? '立方公尺' : 'm3', 0)],
    [t.netInflowOutflow, formatNumber(selected?.totalInflowMinusOutflowM3, language === 'zh' ? '立方公尺' : 'm3', 0)],
    [t.highestDailyRainfall, formatNumber(highestRainfall, 'mm')],
    [t.lowestWaterLevel, formatNumber(selected?.lowestWaterLevelM, 'm')],
  ];
  return (
    <div className="summary-grid">
      {cards.map(([label, value]) => (
        <div className="summary-card" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function OperationParameterChart({
  title,
  records,
  parameter,
  language,
  color = '#0f766e',
}: {
  title: string;
  records: OperationDailyRecord[];
  parameter: OperationParameterKey;
  language: Language;
  color?: string;
}) {
  const data = records.map((record) => ({
    date: record.date.slice(5),
    value: record.values[parameter].value,
  }));
  return (
    <section className="chart-block">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} connectNulls name={operationParameterLabels[language][parameter]} />
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function RainfallTrendChart({ records, language }: { records: OperationDailyRecord[]; language: Language }) {
  const data = records.map((record) => ({
    date: record.date.slice(5),
    rainfall: record.values.catchmentAverageRainfallMm.value,
  }));
  return (
    <section className="chart-block">
      <h3>{translations[language].dailyRainfallTrend}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="rainfall" fill="#2563eb" name={translations[language].catchmentAverageRainfall} />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}

function InflowOutflowChart({ records, language }: { records: OperationDailyRecord[]; language: Language }) {
  const data = records.map((record) => ({
    date: record.date.slice(5),
    inflow: record.values.reservoirInflowM3.value,
    outflow: record.values.reservoirOutflowM3.value,
  }));
  return (
    <section className="chart-block">
      <h3>{translations[language].inflowOutflowTrend}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Line type="monotone" dataKey="inflow" stroke="#0f766e" strokeWidth={2} connectNulls name={translations[language].reservoirInflow} />
          <Line type="monotone" dataKey="outflow" stroke="#b7791f" strokeWidth={2} connectNulls name={translations[language].reservoirOutflow} />
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function MonthlyOperationTrend({
  summaries,
  language,
  title,
  children,
}: {
  summaries: OperationMonthlySummary[];
  language: Language;
  title: string;
  children: ReactNode;
}) {
  if (summaries.length <= 1) return <p className="notice">{translations[language].oneMonthTrendNotice}</p>;
  return (
    <section className="chart-block">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={summaries}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="period" />
          <YAxis />
          <Tooltip />
          {children}
        </LineChart>
      </ResponsiveContainer>
    </section>
  );
}

function OperationDashboard({
  records,
  summaries,
  period,
  language,
}: {
  records: OperationDailyRecord[];
  summaries: OperationMonthlySummary[];
  period: string;
  language: Language;
}) {
  const t = translations[language];
  const dailyRecords = records.filter((record) => record.period === period);
  return (
    <section className="dashboard">
      <div className="section-heading">
        <p>{t.dataDisclaimer}</p>
      </div>
      <OperationSummaryCards summaries={summaries} records={dailyRecords} period={period} language={language} />
      <div className="charts">
        <OperationParameterChart title={t.dailyWaterLevelTrend} records={dailyRecords} parameter="dailyAverageWaterLevelM" language={language} />
        <OperationParameterChart title={t.effectiveStorageTrend} records={dailyRecords} parameter="effectiveStorageMillionM3" language={language} color="#2563eb" />
        <RainfallTrendChart records={dailyRecords} language={language} />
        <InflowOutflowChart records={dailyRecords} language={language} />
        <OperationParameterChart title={t.netInflowTrend} records={dailyRecords} parameter="inflowMinusOutflowM3" language={language} color="#b7791f" />
        <OperationParameterChart title={t.nanshiRiverFlow} records={dailyRecords} parameter="nanshiRiverFlowM3" language={language} />
        <OperationParameterChart title={t.combinedRawWater} records={dailyRecords} parameter="combinedRawWaterM3" language={language} color="#2563eb" />
        <MonthlyOperationTrend summaries={summaries} language={language} title={t.monthlyWaterLevelTrend}>
          <Line type="monotone" dataKey="avgWaterLevelM" stroke="#0f766e" strokeWidth={2} connectNulls name={t.avgWaterLevel} />
        </MonthlyOperationTrend>
        <MonthlyOperationTrend summaries={summaries} language={language} title={t.monthlyStorageTrend}>
          <Line type="monotone" dataKey="avgEffectiveStorageMillionM3" stroke="#2563eb" strokeWidth={2} connectNulls name={t.effectiveStorage} />
        </MonthlyOperationTrend>
        <MonthlyOperationTrend summaries={summaries} language={language} title={t.monthlyOperationTrend}>
          <Line type="monotone" dataKey="totalCatchmentRainfallMm" stroke="#2563eb" strokeWidth={2} connectNulls name={t.totalRainfall} />
          <Line type="monotone" dataKey="totalReservoirInflowM3" stroke="#0f766e" strokeWidth={2} connectNulls name={t.totalInflow} />
          <Line type="monotone" dataKey="totalReservoirOutflowM3" stroke="#b7791f" strokeWidth={2} connectNulls name={t.totalOutflow} />
        </MonthlyOperationTrend>
      </div>
    </section>
  );
}

function CombinedReservoirContextDashboard({
  waterRecords,
  hydrometSummaries,
  operationSummaries,
  language,
}: {
  waterRecords: WaterQualityRecord[];
  hydrometSummaries: HydrometMonthlySummary[];
  operationSummaries: OperationMonthlySummary[];
  language: Language;
}) {
  const joined = joinMonitoringDataByPeriod(waterRecords, hydrometSummaries, operationSummaries).map((entry) => ({
    period: entry.period,
    airTemperature: entry.hydromet?.avgTemperatureC ?? null,
    solarRadiation: entry.hydromet?.totalSolarRadiationCalCm2 ?? null,
    rainfall: entry.operation?.totalCatchmentRainfallMm ?? null,
    inflow: entry.operation?.totalReservoirInflowM3 ?? null,
    storage: entry.operation?.avgEffectiveStorageMillionM3 ?? null,
    waterLevel: entry.operation?.avgWaterLevelM ?? null,
    waterTemperature: averageWaterQualityParameter(entry.waterRecords, 'waterTemperatureC'),
    turbidity: averageWaterQualityParameter(entry.waterRecords, 'turbidityNTU'),
    phosphorus: averageWaterQualityParameter(entry.waterRecords, 'totalPhosphorusUgL'),
    chlorophyll: averageWaterQualityParameter(entry.waterRecords, 'chlorophyllAUgL'),
    algae: averageWaterQualityParameter(entry.waterRecords, 'algaeCellsPerML'),
    transparency: averageWaterQualityParameter(entry.waterRecords, 'transparencyM'),
    dissolvedOxygen: averageWaterQualityParameter(entry.waterRecords, 'dissolvedOxygenMgL'),
    pH: averageWaterQualityParameter(entry.waterRecords, 'pH'),
  }));
  const t = translations[language];
  return (
    <section className="dashboard">
      <div className="section-heading">
        <h2>{t.reservoirOperationComparison}</h2>
        <p>{t.operationComparisonNotice}</p>
      </div>
      {!joined.length ? (
        <p className="notice">{t.oneMonthTrendNotice}</p>
      ) : (
      <div className="charts">
        {[
          ['rainfall', 'turbidity', language === 'zh' ? '集水區雨量 vs 濁度' : 'Catchment rainfall vs turbidity'],
          ['rainfall', 'phosphorus', language === 'zh' ? '集水區雨量 vs 總磷' : 'Catchment rainfall vs total phosphorus'],
          ['inflow', 'turbidity', language === 'zh' ? '進流量 vs 濁度' : 'Inflow vs turbidity'],
          ['inflow', 'algae', language === 'zh' ? '進流量 vs 藻類數' : 'Inflow vs algae count'],
          ['storage', 'transparency', language === 'zh' ? '有效蓄水量 vs 透明度' : 'Effective storage vs transparency'],
          ['waterLevel', 'waterTemperature', language === 'zh' ? '水位 vs 水溫' : 'Water level vs water temperature'],
          ['solarRadiation', 'chlorophyll', language === 'zh' ? '日輻射量 vs 葉綠素a' : 'Solar radiation vs chlorophyll-a'],
          ['airTemperature', 'waterTemperature', language === 'zh' ? '氣溫 vs 水溫' : 'Air temperature vs water temperature'],
          ['airTemperature', 'algae', language === 'zh' ? '平均溫度 vs 藻類數' : 'Average temperature vs algae count'],
          ['storage', 'dissolvedOxygen', language === 'zh' ? '溶氧量與蓄水量對照' : 'Dissolved oxygen with storage context'],
        ].map(([leftKey, rightKey, title]) => (
          <section className="chart-block" key={title}>
            <h3>{title}</h3>
            <ResponsiveContainer width="100%" height={230}>
              <LineChart data={joined}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="period" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey={leftKey} stroke="#b7791f" strokeWidth={2} connectNulls />
                <Line type="monotone" dataKey={rightKey} stroke="#0f766e" strokeWidth={2} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </section>
        ))}
      </div>
      )}
    </section>
  );
}

function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => spreadsheetCsvCell(row[header])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function MonitoringDataTable({
  waterRecords,
  hydrometRecords,
  operationRecords,
  waterSummary,
  hydrometSummaries,
  operationSummaries,
  waterParameter,
  hydrometParameter,
  operationParameter,
  language,
}: {
  waterRecords: WaterQualityRecord[];
  hydrometRecords: HydrometDailyRecord[];
  operationRecords: OperationDailyRecord[];
  waterSummary: WaterQualitySummary;
  hydrometSummaries: HydrometMonthlySummary[];
  operationSummaries: OperationMonthlySummary[];
  waterParameter: WaterQualityParameterKey;
  hydrometParameter: HydrometParameterKey;
  operationParameter: OperationParameterKey;
  language: Language;
}) {
  const t = translations[language];
  const [mode, setMode] = useState<TableMode>('waterRecords');
  const rows = mode === 'waterRecords'
    ? waterRecords.map((record) => ({
        period: record.period,
        station: record.stationName,
        group: groupLabels[language][record.stationGroup],
        parameter: parameterLabels[language][waterParameter],
        value: formatValue(record.values[waterParameter], parameterUnits[waterParameter]),
        raw: record.values[waterParameter].raw,
      }))
    : mode === 'hydrometDaily'
      ? hydrometRecords.map((record) => ({
          date: record.date,
          period: record.period,
          dayType: record.weekday === 0 || record.weekday === 6 ? translations[language].weekends : translations[language].weekdays,
          parameter: hydrometParameterLabels[language][hydrometParameter],
          value: hydrometParameter === 'windDirection'
            ? record.windDirection ?? '-'
            : formatNumber(record.values[hydrometParameter].value, hydrometParameterUnits[hydrometParameter]),
          windDirection: record.windDirection ?? '-',
        }))
      : mode === 'operationDaily'
        ? operationRecords.map((record) => ({
            date: record.date,
            period: record.period,
            dayType: record.weekday === 0 || record.weekday === 6 ? translations[language].weekends : translations[language].weekdays,
            parameter: operationParameterLabels[language][operationParameter],
            value: formatNumber(record.values[operationParameter].value, operationParameterUnits[language][operationParameter], operationParameter === 'dailyAverageWaterLevelM' || operationParameter === 'effectiveStorageMillionM3' ? 1 : 0),
            raw: record.values[operationParameter].raw,
          }))
      : mode === 'waterSummary'
        ? waterSummary.periods.map((period) => ({ period, source: t.waterQuality }))
        : mode === 'hydrometSummary'
          ? hydrometSummaries.map((summary) => ({
              period: summary.period,
              days: summary.dayCount,
              avgTemperature: formatNumber(summary.avgTemperatureC, '℃'),
              totalEvaporation: formatNumber(summary.totalEvaporationMm, 'mm'),
              dominantWindDirection: summary.dominantWindDirection ?? '-',
            }))
          : operationSummaries.map((summary) => ({
              period: summary.period,
              days: summary.dayCount,
              avgWaterLevel: formatNumber(summary.avgWaterLevelM, 'm'),
              totalRainfall: formatNumber(summary.totalCatchmentRainfallMm, 'mm'),
              totalInflow: formatNumber(summary.totalReservoirInflowM3, language === 'zh' ? '立方公尺' : 'm3', 0),
              totalOutflow: formatNumber(summary.totalReservoirOutflowM3, language === 'zh' ? '立方公尺' : 'm3', 0),
            }));
  return (
    <section className="table-section">
      <div className="section-heading">
        <h2>{t.dataTable}</h2>
        <button className="text-button" onClick={() => downloadCsv(`${mode}.csv`, rows)}>{t.exportCsv}</button>
      </div>
      <div className="segmented table-modes" tabIndex={0} role="group" aria-label={text(language, '表格模式', 'Table modes')}>
        {[
          ['waterRecords', t.waterQualityRecords],
          ['hydrometDaily', t.hydrometDailyRecords],
          ['operationDaily', t.operationDailyRecords],
          ['waterSummary', t.waterQualityMonthlySummaries],
          ['hydrometSummary', t.hydrometMonthlySummaries],
          ['operationSummary', t.operationMonthlySummaries],
        ].map(([id, label]) => (
          <button key={id} className={mode === id ? 'active' : ''} onClick={() => setMode(id as TableMode)}>{label}</button>
        ))}
      </div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={t.dataTable}>
        <table>
          <thead>
            <tr>
              {Object.keys(rows[0] ?? {}).map((header) => <th key={header}>{header}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {Object.values(row).map((value, valueIndex) => <td key={valueIndex}>{String(value)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DataQualityNotice({ language }: { language: Language }) {
  const t = translations[language];
  return (
    <section className="notice-block">
      <p>{t.ndNote}</p>
      <p>{t.dataDisclaimer}</p>
    </section>
  );
}

function Footer({ language }: { language: Language }) {
  return <footer>{translations[language].footer} <a href={`${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt`}>{text(language, '授權與第三方聲明', 'Licenses and third-party notices')}</a></footer>;
}

export default function App() {
  const [exploring, setExploring] = useState(false);
  const exploreEntry = useRef<HTMLButtonElement>(null);
  const pendingDestinationFocus = useRef(false);
  // A cold evidence entry may need to load legacy data before its heading exists.
  useEffect(() => {
    if (exploring || !pendingDestinationFocus.current) return;
    const heading = document.querySelector<HTMLElement>('[data-dashboard] h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
      pendingDestinationFocus.current = false;
    }
  });
  function returnToDashboard() {
    setExploring(false);
    requestAnimationFrame(() => exploreEntry.current?.focus());
  }
  function navigateFromExplorer(tab: MonitoringTab) {
    pendingDestinationFocus.current = true;
    setActiveTab(tab);
    setExploring(false);
  }
  const [language, setLanguageState] = useState<Language>(readSavedLanguage);
  const [records, setRecords] = useState<WaterQualityRecord[]>([]);
  const [summary, setSummary] = useState<WaterQualitySummary | null>(null);
  const [stationLocations, setStationLocations] = useState<StationLocation[]>([]);
  const [hydrometRecords, setHydrometRecords] = useState<HydrometDailyRecord[]>([]);
  const [hydrometSummaries, setHydrometSummaries] = useState<HydrometMonthlySummary[]>([]);
  const [operationRecords, setOperationRecords] = useState<OperationDailyRecord[]>([]);
  const [operationSummaries, setOperationSummaries] = useState<OperationMonthlySummary[]>([]);
  const [riverRecords, setRiverRecords] = useState<RiverWaterQualityRecord[]>([]);
  const [riverSummary, setRiverSummary] = useState<RiverWaterQualitySummary | null>(null);
  const [riverLocations, setRiverLocations] = useState<RiverStationLocation[]>([]);
  const [pumpingStations, setPumpingStations] = useState<PumpingStation[]>([]);
  const [pumpingSummary, setPumpingSummary] = useState<PumpingStationSummary | null>(null);
  const [sedimentationBasins, setSedimentationBasins] = useState<SedimentationBasinFacilityRecord[]>([]);
  const [sedimentationBasinSummary, setSedimentationBasinSummary] = useState<SedimentationBasinFacilitySummary | null>(null);
  const [twcSupportRecords, setTwcSupportRecords] = useState<TaipeiWaterSupportTwcMonthlyRecord[]>([]);
  const [twcSupportSummary, setTwcSupportSummary] = useState<TaipeiWaterSupportTwcSummary | null>(null);
  const [parkWaterSafetyRecords, setParkWaterSafetyRecords] = useState<ParkWaterSafetyEquipmentRecord[]>([]);
  const [parkWaterSafetySummary, setParkWaterSafetySummary] = useState<ParkWaterSafetyEquipmentSummary | null>(null);
  const [clearWaterRecords, setClearWaterRecords] = useState<TreatmentPlantClearWaterQualityRecord[]>([]);
  const [clearWaterSummary, setClearWaterSummary] = useState<TreatmentPlantClearWaterQualitySummary | null>(null);
  const [tapWaterBusinessRecords, setTapWaterBusinessRecords] = useState<TapWaterBusinessKeyMetricRecord[]>([]);
  const [tapWaterBusinessSummary, setTapWaterBusinessSummary] = useState<TapWaterBusinessKeyMetricSummary | null>(null);
  const [ctsiRecords, setCtsiRecords] = useState<CarlsonTrophicStateIndexRecord[]>([]);
  const [ctsiSummary, setCtsiSummary] = useState<CarlsonTrophicStateIndexSummary | null>(null);
  const [sedimentationSurveyRecords, setSedimentationSurveyRecords] = useState<ReservoirSedimentationSurveyRecord[]>([]);
  const [sedimentationSurveySummary, setSedimentationSurveySummary] = useState<ReservoirSedimentationSurveySummary | null>(null);
  const [stormMachineryRecords, setStormMachineryRecords] = useState<StormMachineryDeploymentSite[]>([]);
  const [stormMachinerySummary, setStormMachinerySummary] = useState<StormMachinerySummary | null>(null);
  const [riverEcologyRecords, setRiverEcologyRecords] = useState<RiverEcologyRecord[]>([]); const [riverEcologySummary, setRiverEcologySummary] = useState<RiverEcologySummary | null>(null);
  const [amphibianRecords, setAmphibianRecords] = useState<AmphibianObservation[]>([]); const [amphibianSummary, setAmphibianSummary] = useState<AmphibianSummary | null>(null);
  const [butterflyRecords, setButterflyRecords] = useState<ButterflyObservation[]>([]); const [butterflySummary, setButterflySummary] = useState<ButterflySummary | null>(null);
  const [dragonflyRecords, setDragonflyRecords] = useState<DragonflyObservation[]>([]); const [dragonflySummary, setDragonflySummary] = useState<DragonflySummary | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selectedStation, setSelectedStation] = useState('');
  const [activeTab, setActiveTab] = useState<MonitoringTab>(() => tabFromHash(location.hash));
  const independentDataTab = activeTab === 'preparednessDecision' || activeTab === 'riverWaterPolicy' || isWaterExpansionTab(activeTab);
  const [hydrometParameter, setHydrometParameter] = useState<HydrometParameterKey>('avgTemperatureC');
  const [hydrometDayType, setHydrometDayType] = useState<DayTypeFilter>('all');
  const [hydrometStartDate, setHydrometStartDate] = useState('');
  const [hydrometEndDate, setHydrometEndDate] = useState('');
  const [operationParameter, setOperationParameter] = useState<OperationParameterKey>('dailyAverageWaterLevelM');
  const [operationDayType, setOperationDayType] = useState<DayTypeFilter>('all');
  const [operationStartDate, setOperationStartDate] = useState('');
  const [operationEndDate, setOperationEndDate] = useState('');
  const [operationYear, setOperationYear] = useState('');
  const [operationMonth, setOperationMonth] = useState('');
  const [operationRainfallCategory, setOperationRainfallCategory] = useState('');
  const [operationNetDirection, setOperationNetDirection] = useState('');
  const [operationWaterLevelCategory, setOperationWaterLevelCategory] = useState('');
  const [operationMissingOnly, setOperationMissingOnly] = useState(false);
  const [operationSearch, setOperationSearch] = useState('');

  const latestPeriod = useMemo(() => getLatestPeriod(records), [records]);
  const periods = useMemo(() => [...new Set([
    ...records.map((record) => record.period),
    ...hydrometSummaries.map((record) => record.period),
    ...operationSummaries.map((record) => record.period),
  ])].sort(), [records, hydrometSummaries, operationSummaries]);
  const stations = useMemo(() => [...new Set(records.map((record) => record.stationName))].sort((a, b) => a.localeCompare(b, 'zh-Hant')), [records]);
  const [filters, setFilters] = useState<Filters>({
    period: '',
    stationGroup: 'all',
    stationName: 'all',
    parameter: 'turbidityNTU',
    search: '',
  });

  useEffect(() => {
    if (independentDataTab || summary) return;
    const fetchJson = async <T,>(fileName: string): Promise<T> => {
      const response = await fetch(dataUrl(fileName));
      if (!response.ok) throw new Error(`Failed to load ${fileName}: ${response.status}`);
      return response.json() as Promise<T>;
    };

    Promise.all([
      fetchJson<WaterQualityRecord[]>('water-quality-records.json'),
      fetchJson<WaterQualitySummary>('water-quality-summary.json'),
      fetchJson<StationLocation[]>('station-locations.json'),
      fetchJson<HydrometDailyRecord[]>('hydromet-daily-records.json'),
      fetchJson<HydrometMonthlySummary[]>('hydromet-monthly-summary.json'),
      fetchJson<OperationDailyRecord[]>('operation-daily-records.json'),
      fetchJson<OperationMonthlySummary[]>('operation-monthly-summary.json'),
      fetchJson<RiverWaterQualityRecord[]>('river-water-quality-records.json'),
      fetchJson<RiverWaterQualitySummary>('river-water-quality-summary.json'),
      fetchJson<RiverStationLocation[]>('river-station-locations.json'),
      fetchJson<PumpingStation[]>('pumping-stations.json'),
      fetchJson<PumpingStationSummary>('pumping-station-summary.json'),
      fetchJson<SedimentationBasinFacilityRecord[]>('sedimentation-basin-facilities.json'),
      fetchJson<SedimentationBasinFacilitySummary>('sedimentation-basin-facility-summary.json'),
      fetchJson<TaipeiWaterSupportTwcMonthlyRecord[]>('taipei-water-support-twc-monthly-records.json'),
      fetchJson<TaipeiWaterSupportTwcSummary>('taipei-water-support-twc-summary.json'),
      fetchJson<ParkWaterSafetyEquipmentRecord[]>('park-water-safety-equipment-records.json'),
      fetchJson<ParkWaterSafetyEquipmentSummary>('park-water-safety-equipment-summary.json'),
      fetchJson<TreatmentPlantClearWaterQualityRecord[]>('tap-water-treatment-plant-clear-water-quality-records.json'),
      fetchJson<TreatmentPlantClearWaterQualitySummary>('tap-water-treatment-plant-clear-water-quality-summary.json'),
      fetchJson<TapWaterBusinessKeyMetricRecord[]>('tap-water-business-key-metrics.json'),
      fetchJson<TapWaterBusinessKeyMetricSummary>('tap-water-business-key-metric-summary.json'),
      fetchJson<CarlsonTrophicStateIndexRecord[]>('carlson-trophic-state-index.json'),
      fetchJson<CarlsonTrophicStateIndexSummary>('carlson-trophic-state-index-summary.json'),
      fetchJson<ReservoirSedimentationSurveyRecord[]>('reservoir-sedimentation-surveys/records.json'),
      fetchJson<ReservoirSedimentationSurveySummary>('reservoir-sedimentation-surveys/summary.json'),
      fetchJson<StormMachineryDeploymentSite[]>('storm-rainfall-rented-machinery-sites/records.json'),
      fetchJson<StormMachinerySummary>('storm-rainfall-rented-machinery-sites/metadata.json'),
      fetchJson<RiverEcologyRecord[]>('river-ecology/records.json'), fetchJson<RiverEcologySummary>('river-ecology/summary.json'),
      fetchJson<AmphibianObservation[]>('amphibian-ecology/records.json'), fetchJson<AmphibianSummary>('amphibian-ecology/summary.json'),
      fetchJson<ButterflyObservation[]>('butterfly-ecology/records.json'), fetchJson<ButterflySummary>('butterfly-ecology/summary.json'),
      fetchJson<DragonflyObservation[]>('dragonfly-ecology/records.json'), fetchJson<DragonflySummary>('dragonfly-ecology/summary.json'),
    ]).then(([recordData, summaryData, locationData, hydrometDailyData, hydrometMonthlyData, operationDailyData, operationMonthlyData, riverRecordData, riverSummaryData, riverLocationData, pumpingStationData, pumpingSummaryData, sedimentationBasinData, sedimentationBasinSummaryData, twcSupportRecordData, twcSupportSummaryData, parkWaterSafetyRecordData, parkWaterSafetySummaryData, clearWaterRecordData, clearWaterSummaryData, tapWaterBusinessRecordData, tapWaterBusinessSummaryData, ctsiRecordData, ctsiSummaryData, sedimentationSurveyData, sedimentationSurveySummaryData, stormMachineryData, stormMachinerySummaryData, ecologyData, ecologySummaryData, amphibianData, amphibianSummaryData, butterflyData, butterflySummaryData, dragonflyData, dragonflySummaryData]) => {
      setRecords(recordData);
      setSummary(summaryData);
      setStationLocations(locationData);
      setHydrometRecords(hydrometDailyData);
      setHydrometSummaries(hydrometMonthlyData);
      setOperationRecords(operationDailyData);
      setOperationSummaries(operationMonthlyData);
      setRiverRecords(riverRecordData);
      setRiverSummary(riverSummaryData);
      setRiverLocations(riverLocationData);
      setPumpingStations(pumpingStationData);
      setPumpingSummary(pumpingSummaryData);
      setSedimentationBasins(sedimentationBasinData);
      setSedimentationBasinSummary(sedimentationBasinSummaryData);
      setTwcSupportRecords(twcSupportRecordData);
      setTwcSupportSummary(twcSupportSummaryData);
      setParkWaterSafetyRecords(parkWaterSafetyRecordData);
      setParkWaterSafetySummary(parkWaterSafetySummaryData);
      setClearWaterRecords(clearWaterRecordData);
      setClearWaterSummary(clearWaterSummaryData);
      setTapWaterBusinessRecords(tapWaterBusinessRecordData);
      setTapWaterBusinessSummary(tapWaterBusinessSummaryData);
      setCtsiRecords(ctsiRecordData);
      setCtsiSummary(ctsiSummaryData);
      setSedimentationSurveyRecords(sedimentationSurveyData);
      setSedimentationSurveySummary(sedimentationSurveySummaryData);
      setStormMachineryRecords(stormMachineryData); setStormMachinerySummary(stormMachinerySummaryData);
      setRiverEcologyRecords(ecologyData); setRiverEcologySummary(ecologySummaryData);
      setAmphibianRecords(amphibianData); setAmphibianSummary(amphibianSummaryData);
      setButterflyRecords(butterflyData); setButterflySummary(butterflySummaryData);
      setDragonflyRecords(dragonflyData); setDragonflySummary(dragonflySummaryData);
    }).catch((error: unknown) => {
      setLoadError(error instanceof Error ? error.message : 'Failed to load water-quality data.');
    });
  }, [independentDataTab]);

  useEffect(() => {
    if (latestPeriod && !filters.period) setFilters((current) => ({ ...current, period: latestPeriod }));
    if (!selectedStation && stations.length) setSelectedStation(stations[0]);
  }, [latestPeriod, filters.period, selectedStation, stations]);

  function setLanguage(nextLanguage: Language) {
    saveLanguage(nextLanguage);
    setLanguageState(nextLanguage);
  }

  const filteredRecords = useMemo(() => filterRecords(records, filters), [records, filters]);
  const latestFilteredRecords = filteredRecords.filter((record) => record.period === filters.period);
  const selectedHydrometPeriod = hydrometRecords.some((record) => record.period === filters.period)
    ? filters.period
    : hydrometSummaries.at(-1)?.period ?? filters.period;
  const filteredHydrometRecords = hydrometRecords.filter((record) => {
    if (record.period !== selectedHydrometPeriod) return false;
    if (hydrometStartDate && record.date < hydrometStartDate) return false;
    if (hydrometEndDate && record.date > hydrometEndDate) return false;
    if (hydrometDayType === 'weekday') return record.weekday !== 0 && record.weekday !== 6;
    if (hydrometDayType === 'weekend') return record.weekday === 0 || record.weekday === 6;
    return true;
  });
  const selectedOperationPeriod = operationRecords.some((record) => record.period === filters.period)
    ? filters.period
    : operationSummaries.at(-1)?.period ?? filters.period;
  const filteredOperationRecords = operationRecords.filter((record) => {
    if (record.period !== selectedOperationPeriod) return false;
    if (operationYear && record.year !== Number(operationYear)) return false;
    if (operationMonth && record.month !== Number(operationMonth)) return false;
    if (operationStartDate && record.date < operationStartDate) return false;
    if (operationEndDate && record.date > operationEndDate) return false;
    if (operationDayType === 'weekday') return record.weekday !== 0 && record.weekday !== 6;
    if (operationDayType === 'weekend') return record.weekday === 0 || record.weekday === 6;
    if (operationRainfallCategory && record.rainfallCategory !== operationRainfallCategory) return false;
    if (operationNetDirection && record.netStorageChangeDirection !== operationNetDirection) return false;
    if (operationWaterLevelCategory && record.waterLevelCategory !== operationWaterLevelCategory) return false;
    if (operationMissingOnly && !record.dataQualityFlags?.length) return false;
    if (operationSearch) {
      const query = operationSearch.trim().toLowerCase();
      if (query && ![record.date, String(record.year), String(record.month), record.sourceResourceName ?? record.sourceResource].join(' ').toLowerCase().includes(query)) return false;
    }
    return true;
  });
  const t = translations[language];

  const explorerAction = <button ref={exploreEntry} type="button" className="explorer-entry" onClick={() => setExploring(true)}><span aria-hidden="true">⬡</span> {text(language, '探索主題', 'Explore Topics')}</button>;
  const dashboard = (() => {
  if (isWaterExpansionTab(activeTab)) {
    return <main><header className="app-header"><div><p className="eyebrow">{text(language, '臺北市公開資料', 'Taipei Open Data')}</p><h1>{text(language, '臺北水環境與水務服務', 'Taipei Water Environment & Services')}</h1></div><LanguageToggle language={language} setLanguage={setLanguage} /></header><MonitoringTabs activeTab={activeTab} setActiveTab={setActiveTab} language={language} explorerAction={explorerAction} /><Suspense fallback={<p role="status">{text(language, '載入模組…', 'Loading module…')}</p>}><WaterExpansionPanel key={activeTab} datasetKey={activeTab} language={language} /></Suspense><Footer language={language} /></main>;
  }

  if (activeTab === 'riverWaterPolicy') {
    return <main className="river-policy-shell"><header className="app-header"><div><p className="eyebrow">GovTech · Policy 13</p><h1>{text(language, '臺北市河川水質監測與長期趨勢證據查核', 'Taipei River Monitoring & Longitudinal Evidence Review')}</h1></div><LanguageToggle language={language} setLanguage={setLanguage} /></header><MonitoringTabs activeTab={activeTab} setActiveTab={setActiveTab} language={language} explorerAction={explorerAction} /><Suspense fallback={<p role="status">{text(language, '載入模組…', 'Loading module…')}</p>}><RiverWaterPolicyDashboard language={language} /></Suspense><Footer language={language} /></main>;
  }

  if (activeTab === 'preparednessDecision') {
    return <main className="preparedness-shell"><header className="app-header"><div><p className="eyebrow">GovTech · Issue 7</p><h1>{text(language, '臺北水環境與防汛整備', 'Taipei Water & Preparedness')}</h1></div><LanguageToggle language={language} setLanguage={setLanguage} /></header><MonitoringTabs activeTab={activeTab} setActiveTab={setActiveTab} language={language} explorerAction={explorerAction} /><Suspense fallback={<p role="status">{text(language, '載入模組…', 'Loading module…')}</p>}><PreparednessDecisionPanel language={language} /></Suspense><Footer language={language} /></main>;
  }

  if (loadError) {
    return (
      <main className="loading" role="alert">
        <p>{loadError}</p>
      </main>
    );
  }

  if (!summary || !riverSummary || !pumpingSummary || !sedimentationBasinSummary || !twcSupportSummary || !parkWaterSafetySummary || !clearWaterSummary || !tapWaterBusinessSummary || !ctsiSummary || !sedimentationSurveySummary || !stormMachinerySummary || !riverEcologySummary || !amphibianSummary || !butterflySummary || !dragonflySummary) {
    return <main className="loading">Loading</main>;
  }

  return (
    <main>
      <header className="app-header">
        <div>
          <p className="eyebrow">{t.latestMonth}: {summary.latestPeriod}</p>
          <h1>{t.appTitle}</h1>
          <p>{t.appSubtitle}</p>
        </div>
        <LanguageToggle language={language} setLanguage={setLanguage} />
      </header>

      <MonitoringTabs activeTab={activeTab} setActiveTab={setActiveTab} language={language} explorerAction={explorerAction} />

      {activeTab !== 'riverWaterQuality' && activeTab !== 'riverEcology' && activeTab !== 'amphibianEcology' && activeTab !== 'butterflyEcology' && activeTab !== 'dragonflyEcology' && activeTab !== 'pumpingStations' && activeTab !== 'stormMachinery' && activeTab !== 'sedimentationBasins' && activeTab !== 'reservoirSedimentationSurveys' && activeTab !== 'twcSupport' && activeTab !== 'parkWaterSafety' && activeTab !== 'clearWaterQuality' && activeTab !== 'tapWaterBusiness' && activeTab !== 'carlsonTrophicStateIndex' && (
        <FilterPanel
          filters={filters}
          setFilters={setFilters}
          language={language}
          periods={periods}
          stations={stations}
        />
      )}

      {(activeTab === 'waterQuality' || activeTab === 'hydromet' || activeTab === 'operation') && <FeitsuiSourceNotice key={activeTab} area={activeTab} language={language} />}

      {activeTab === 'waterQuality' && (
        <>
          <div className="workspace">
            <WaterQualityMap
              records={latestFilteredRecords}
              stationLocations={stationLocations}
              language={language}
              setSelectedStation={setSelectedStation}
            />
            <SelectedStationPanel
              selectedStation={selectedStation}
              records={records}
              parameter={filters.parameter}
              language={language}
            />
            <UnmappedStationsList records={latestFilteredRecords} stationLocations={stationLocations} language={language} />
          </div>
          <p className="notice-block">{t.weatherStationCoordinateNotice}</p>
          <Dashboard records={records} summary={summary} filters={filters} language={language} />
        </>
      )}

      {activeTab === 'hydromet' && (
        <>
          <section className="filters hydromet-filters">
            <label>
              <span>{t.weatherContext}</span>
              <select value={hydrometParameter} onChange={(event) => setHydrometParameter(event.target.value as HydrometParameterKey)}>
                {hydrometParameterKeys.map((parameter) => (
                  <option key={parameter} value={parameter}>{hydrometParameterLabels[language][parameter]}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{t.dayType}</span>
              <select value={hydrometDayType} onChange={(event) => setHydrometDayType(event.target.value as DayTypeFilter)}>
                <option value="all">{t.allDays}</option>
                <option value="weekday">{t.weekdays}</option>
                <option value="weekend">{t.weekends}</option>
              </select>
            </label>
            <label>
              <span>{t.startDate}</span>
              <input
                value={hydrometStartDate}
                onChange={(event) => setHydrometStartDate(event.target.value)}
                inputMode="numeric"
                pattern="\\d{4}-\\d{2}-\\d{2}"
                placeholder="YYYY-MM-DD"
              />
            </label>
            <label>
              <span>{t.endDate}</span>
              <input
                value={hydrometEndDate}
                onChange={(event) => setHydrometEndDate(event.target.value)}
                inputMode="numeric"
                pattern="\\d{4}-\\d{2}-\\d{2}"
                placeholder="YYYY-MM-DD"
              />
            </label>
          </section>
          <HydrometDashboard
            records={filteredHydrometRecords}
            summaries={hydrometSummaries}
            period={selectedHydrometPeriod}
            language={language}
          />
        </>
      )}

      <Suspense fallback={<p role="status">{text(language, '載入模組…', 'Loading module…')}</p>}>
      {activeTab === 'riverWaterQuality' && (
        <RiverWaterQualityPanel records={riverRecords} summary={riverSummary} locations={riverLocations} language={language} />
      )}

      {activeTab === 'pumpingStations' && (
        <PumpingStationsPanel records={pumpingStations} summary={pumpingSummary} language={language} />
      )}
      {activeTab === 'riverEcology' && <RiverEcologyPanel records={riverEcologyRecords} summary={riverEcologySummary} language={language} />}
      {activeTab === 'amphibianEcology' && <AmphibianEcologyPanel records={amphibianRecords} summary={amphibianSummary} language={language} />}
      {activeTab === 'butterflyEcology' && <ButterflyEcologyPanel records={butterflyRecords} summary={butterflySummary} language={language} />}
      {activeTab === 'dragonflyEcology' && <DragonflyEcologyPanel records={dragonflyRecords} summary={dragonflySummary} language={language} />}
      {activeTab === 'stormMachinery' && <StormMachineryPanel records={stormMachineryRecords} summary={stormMachinerySummary} language={language} />}

      {activeTab === 'sedimentationBasins' && (
        <SedimentationBasinsPanel records={sedimentationBasins} summary={sedimentationBasinSummary} language={language} />
      )}

      {activeTab === 'reservoirSedimentationSurveys' && (
        <ReservoirSedimentationSurveysPanel records={sedimentationSurveyRecords} summary={sedimentationSurveySummary} language={language} />
      )}

      {activeTab === 'parkWaterSafety' && (
        <ParkWaterSafetyPanel records={parkWaterSafetyRecords} summary={parkWaterSafetySummary} language={language} />
      )}

      {activeTab === 'clearWaterQuality' && (
        <ClearWaterQualityPanel records={clearWaterRecords} summary={clearWaterSummary} language={language} />
      )}

      {activeTab === 'tapWaterBusiness' && (
        <TapWaterBusinessPanel records={tapWaterBusinessRecords} summary={tapWaterBusinessSummary} language={language} />
      )}

      {activeTab === 'carlsonTrophicStateIndex' && (
        <CarlsonTrophicStateIndexPanel records={ctsiRecords} summary={ctsiSummary} language={language} />
      )}

      {activeTab === 'twcSupport' && (
        <TwcSupportPanel records={twcSupportRecords} summary={twcSupportSummary} language={language} />
      )}

      </Suspense>

      {activeTab === 'operation' && (
        <>
          <section className="filters hydromet-filters">
            <label>
              <span>{t.reservoirOperation}</span>
              <select value={operationParameter} onChange={(event) => setOperationParameter(event.target.value as OperationParameterKey)}>
                {operationParameterKeys.map((parameter) => (
                  <option key={parameter} value={parameter}>{operationParameterLabels[language][parameter]}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{t.dayType}</span>
              <select value={operationDayType} onChange={(event) => setOperationDayType(event.target.value as DayTypeFilter)}>
                <option value="all">{t.allDays}</option>
                <option value="weekday">{t.weekdays}</option>
                <option value="weekend">{t.weekends}</option>
              </select>
            </label>
            <label><span>{t.year}</span><select value={operationYear} onChange={(event) => setOperationYear(event.target.value)}><option value="">{t.all}</option>{[...new Set(operationRecords.map((record) => record.year))].sort((a, b) => a - b).map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label><span>{t.month}</span><select value={operationMonth} onChange={(event) => setOperationMonth(event.target.value)}><option value="">{t.all}</option>{Array.from({ length: 12 }, (_, index) => index + 1).map((month) => <option key={month} value={month}>{month}</option>)}</select></label>
            <label><span>{text(language, '雨量類別', 'Rainfall category')}</span><select value={operationRainfallCategory} onChange={(event) => setOperationRainfallCategory(event.target.value)}><option value="">{t.all}</option><option value="none">{text(language, '無雨', 'None')}</option><option value="light">{text(language, '小雨', 'Light')}</option><option value="moderate">{text(language, '中雨', 'Moderate')}</option><option value="heavy">{text(language, '大雨', 'Heavy')}</option><option value="unknown">{text(language, '未知', 'Unknown')}</option></select></label>
            <label><span>{text(language, '淨蓄水變化方向', 'Net storage direction')}</span><select value={operationNetDirection} onChange={(event) => setOperationNetDirection(event.target.value)}><option value="">{t.all}</option><option value="positive">{text(language, '增加', 'Positive')}</option><option value="negative">{text(language, '減少', 'Negative')}</option><option value="neutral">{text(language, '持平', 'Neutral')}</option><option value="unknown">{text(language, '未知', 'Unknown')}</option></select></label>
            <label><span>{text(language, '水位類別', 'Water-level category')}</span><select value={operationWaterLevelCategory} onChange={(event) => setOperationWaterLevelCategory(event.target.value)}><option value="">{t.all}</option><option value="low">{text(language, '低', 'Low')}</option><option value="normal">{text(language, '一般', 'Normal')}</option><option value="high">{text(language, '高', 'High')}</option><option value="unknown">{text(language, '未知', 'Unknown')}</option></select></label>
            <label><span>{t.searchPlaceholder}</span><input value={operationSearch} onChange={(event) => setOperationSearch(event.target.value)} /></label>
            <label><span>{text(language, '缺失值', 'Missing values')}</span><input type="checkbox" checked={operationMissingOnly} onChange={(event) => setOperationMissingOnly(event.target.checked)} /></label>
            <label>
              <span>{t.startDate}</span>
              <input
                value={operationStartDate}
                onChange={(event) => setOperationStartDate(event.target.value)}
                inputMode="numeric"
                pattern="\\d{4}-\\d{2}-\\d{2}"
                placeholder="YYYY-MM-DD"
              />
            </label>
            <label>
              <span>{t.endDate}</span>
              <input
                value={operationEndDate}
                onChange={(event) => setOperationEndDate(event.target.value)}
                inputMode="numeric"
                pattern="\\d{4}-\\d{2}-\\d{2}"
                placeholder="YYYY-MM-DD"
              />
            </label>
          </section>
          <OperationDashboard
            records={filteredOperationRecords}
            summaries={operationSummaries}
            period={selectedOperationPeriod}
            language={language}
          />
        </>
      )}

      {activeTab === 'combinedDashboard' && (
        <CombinedReservoirContextDashboard
          waterRecords={records}
          hydrometSummaries={hydrometSummaries}
          operationSummaries={operationSummaries}
          language={language}
        />
      )}

      {activeTab === 'dataTable' && (
        <MonitoringDataTable
          waterRecords={filteredRecords}
          hydrometRecords={filteredHydrometRecords}
          operationRecords={filteredOperationRecords}
          waterSummary={summary}
          hydrometSummaries={hydrometSummaries}
          operationSummaries={operationSummaries}
          waterParameter={filters.parameter}
          hydrometParameter={hydrometParameter}
          operationParameter={operationParameter}
          language={language}
        />
      )}

      <DataQualityNotice language={language} />
      <Footer language={language} />
    </main>
  );
  })();
  return <>
    {exploring && <ExplorerBoundary language={language} onBack={returnToDashboard} onNavigate={navigateFromExplorer}>
      <Suspense fallback={<main><p role="status">{text(language, '載入模組…', 'Loading module…')}</p><button onClick={returnToDashboard}>{text(language, '返回儀表板', 'Return to Dashboard')}</button></main>}>
        <CivicExplorer language={language} onNavigate={navigateFromExplorer} onBack={returnToDashboard} />
      </Suspense>
    </ExplorerBoundary>}
    <div data-dashboard hidden={exploring}>{dashboard}</div>
  </>;

}

/** Keep navigation available even if the optional chunk cannot load. */
class ExplorerBoundary extends Component<{ language: Language; onBack: () => void; onNavigate: (tab: MonitoringTab) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  private heading = { current: null as HTMLHeadingElement | null };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidMount() {
    this.heading.current?.focus();
  }
  componentDidUpdate() {
    if (this.state.failed) this.heading.current?.focus();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const { language, onBack, onNavigate } = this.props;
    return <main className="explore-fallback"><h1 ref={this.heading} tabIndex={-1}>{text(language, '主題清單', 'Topic list')}</h1><p role="alert">{text(language, '無法載入主題圖，請使用下方清單。', 'The topic scene could not load. Use the complete list below.')}</p><button onClick={onBack}>{text(language, '返回儀表板', 'Return to Dashboard')}</button>{getNavigationCategories(language).map(group => <section key={group.id}><h2>{group.label}</h2><ul>{group.tabs.map(tab => <li key={tab.id}><button onClick={() => onNavigate(tab.id)}>{tab.label}</button></li>)}</ul></section>)}</main>;
  }
}
