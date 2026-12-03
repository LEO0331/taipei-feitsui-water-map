import { leakageSources, parseLeakageRates } from './convertLeakageRates';
import { fetchAuditedSources } from './groundwaterSources';

export async function fetchLeakageRates(root = process.cwd()) {
  return fetchAuditedSources(root, 'leakage-rates', leakageSources, (bytes, entry) => { parseLeakageRates(bytes, entry); });
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('/fetchLeakageRates.ts')) fetchLeakageRates().catch(error => { console.error(error); process.exitCode = 1; });
