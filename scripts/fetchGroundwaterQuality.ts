import { groundwaterSources, parseGroundwaterQuality } from './convertGroundwaterQuality';
import { fetchAuditedSources } from './groundwaterSources';

export async function fetchGroundwaterQuality(root = process.cwd()) {
  return fetchAuditedSources(root, 'groundwater-quality', groundwaterSources, (bytes, entry) => { parseGroundwaterQuality(bytes, entry); });
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('/fetchGroundwaterQuality.ts')) fetchGroundwaterQuality().catch(error => { console.error(error); process.exitCode = 1; });
