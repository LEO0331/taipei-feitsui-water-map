export type WaterExpansionKey = 'sewer-connections' | 'wastewater-statistics' | 'groundwater-quality' | 'leakage-rates';

export type LocalizedLabel = { zh: string; en: string };
export type WaterExpansionMetric = { id: string; label: LocalizedLabel; unit: string };
export type WaterExpansionRecord = {
  id: string;
  period: string;
  area: string;
  metric: string;
  raw: string;
  value: number | null;
  qualifier: 'exact' | 'less_than' | 'not_detected' | 'missing' | 'unparsed';
  sourceFile: string;
  sourceRow: number;
};

export type WaterExpansionSource = {
  datasetId: string;
  title: string;
  pageUrl: string;
  resourceUrl: string;
  file: string;
  sha256: string;
  retrievedAt: string;
  publishedAt?: string;
};

export type WaterExpansionDataset = {
  schemaVersion: '1.0.0';
  key: WaterExpansionKey;
  title: LocalizedLabel;
  description: LocalizedLabel;
  notice: LocalizedLabel;
  publisher: string;
  sources: WaterExpansionSource[];
  metrics: WaterExpansionMetric[];
  records: WaterExpansionRecord[];
  coverage: { firstPeriod: string; lastPeriod: string };
  issues: string[];
};
