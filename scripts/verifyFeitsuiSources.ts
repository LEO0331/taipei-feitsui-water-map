import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Verify acquired API evidence and its converter envelope, while identifying retained legacy inputs. */
export async function verifyFeitsuiSources(root = process.cwd()) {
  for (const area of ['water', 'hydromet', 'operation']) {
    const directory = path.join(root, `data/raw/feitsui-${area}`);
    const index = JSON.parse(await readFile(path.join(directory, 'resource-index.json'), 'utf8')) as {
      resources: Array<{ file: string; title: string; originalBytes?: string; sha256?: string }>;
      errors?: Array<unknown>;
    };
    let verified = 0;
    for (const source of index.resources) {
      if (!source.sha256 || !source.originalBytes) continue;
      if (!/^[a-f0-9]{64}$/.test(source.sha256) || !/^source-bytes\/[a-f0-9-]{36}\.json$/.test(source.originalBytes) || path.basename(source.file) !== source.file) throw new Error(`Invalid ${area} source pointer`);
      const original = await readFile(path.join(directory, source.originalBytes));
      assert.equal(createHash('sha256').update(original).digest('hex'), source.sha256, `${area}/${source.file} source hash`);
      const envelope = JSON.parse(await readFile(path.join(directory, source.file), 'utf8'));
      assert.deepEqual(envelope.result, JSON.parse(original.toString('utf8')).result, `${area}/${source.file} converter envelope differs from acquired evidence`);
      verified++;
    }
    console.log(`Feitsui ${area}: ${verified} acquired sources verified; ${index.resources.length - verified} legacy inputs retained; ${index.errors?.length ?? 0} acquisition exclusions recorded.`);
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/verifyFeitsuiSources.ts')) verifyFeitsuiSources().catch(error => { console.error(error); process.exitCode = 1; });
