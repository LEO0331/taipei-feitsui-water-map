# December 2026 water-data expansion

Review date: 2026-12-03. Feature: `feat-024`. This extends the existing static bilingual dashboard. Official acquisition happens only in Node scripts; deployed panels read local JSON.

## Accepted additions

| Module / official catalogue | Actual accepted content | Interpretation |
| --- | --- | --- |
| [Household sewer connections](https://data.taipei/dataset/detail?id=b84b1ca7-90ca-4f1a-a9a5-e706c04dcda2) | 2026-10; 13 source rows (city total and twelve districts), six indicators, 78 long records | A single district snapshot. No downloadable historical district series was established. Keep the city total out of district sums/comparisons. Preserve the published connection rate rather than substituting the combined three-category total divided by households. |
| [Monthly environmental statistics, water indicators only](https://data.taipei/dataset/detail?id=0ca1226a-14e3-428c-ba60-7064e66b0003) | 346 months, 1998-01–2026-10; sewer connection rate, treatment rate and three river BOD series; 1,730 long records | Preserve 102 literal historical connection-rate zeros and eight treatment rates above 100%, without recoding, clamping or asserting denominator continuity. River aggregates can overlap the existing monitoring data. No causal or compliance conclusions. |
| [Groundwater monitoring](https://data.taipei/dataset/detail?id=39a1870f-5bd3-49e7-8058-19742b0a5aaa) | Four annual editions, 2023–2026; 48 published well-quarter rows × 16 indicators = 768 long records. Observed coverage 2023-Q1–2026-Q3. | Three well rows per quarter, but four distinct source labels across editions: the 2026 Neihu label differs from the earlier text. No unverified alias merge or longitudinal identity claim. The 2026-Q4 rows retain 48 empty indicator cells. Qualifiers: 540 exact, 123 ND, 57 less-than, 48 missing. No invented sampling dates or coordinates. |
| [Official leakage rates](https://data.taipei/dataset/detail?id=3712cb95-492a-480f-83b6-02e30f318868) | 20 annual rows, 2006–2025; latest published rate 9.98% | Actual CSV extends beyond the catalogue's stated 2024 endpoint. Official leakage differs from the existing business KPI's approximate unbilled-water difference. |

Exact resource URLs, retrieval dates, source filenames and full SHA-256 hashes are stored in each `data/raw/<module>/source-metadata.json` and public snapshot. Original CSV byte preservation is enforced by `.gitattributes`; conversion verifies hashes before publication. Failed acquisition, schema validation or hash checks preserve the accepted manifest and previous public snapshot. New immutable raw files can remain unadmitted after a disk failure; their presence alone does not admit them.

Missing, ND and less-than values retain the original text and have no exact numeric value. Charts use exact values for one source area and metric; gaps and duplicate periods are not averaged or connected. Exports include units, qualifiers, raw values, source rows, resource URLs and source hashes, with spreadsheet formula protection. The sewer comparison excludes the city-total row. Snapshot coverage is independent of selected filters and published placeholders.

## Refresh and reproduction

Intentional network acquisition:

```sh
npm run data:fetch:sewer-connections -- --refresh
npm run data:fetch:wastewater-statistics -- --refresh
npm run data:fetch:groundwater-quality
npm run data:fetch:leakage-rates
npm run fetch:water
npm run fetch:hydromet
npm run fetch:operation
```

The sewer and wastewater commands default to retaining local sources unless `--refresh` is specified. Groundwater and leakage refresh the explicitly selected official resource IDs; update their audited source definitions when a new annual edition is published. Feitsui commands discover dataset-bound monthly resource objects, retain existing historical files and acquire missing resources; `-- --force` explicitly reacquires existing resources.

Offline reproduction:

```sh
npm run data:convert:water-expansion
npm run data:verify:water-expansion
npm run convert:data
```

The standard `./init.sh` includes offline conversion of all four additions, source-hash verification, tests, TypeScript checking and root/Pages builds. No network source refresh is part of startup. Policy #13 and preparedness immutable snapshots retain their existing cutoffs and conclusions.

## Cross-dashboard exclusions

The local sibling-project audit excluded public-works statistics (`b60ae44f-2c0e-4b9f-b76c-914db5213c78`, 1999 dashboard), drinking fountains/direct-drinking stations (bin dashboard), bird/reptile surveys (zoo guide), water-refill stores (friendly-food dashboard), and safety-map flood-history/swimming-hygiene sources. No use of the four admitted dataset IDs was found in sibling dashboards. Existing dragonfly ecology was not added again.

## Feitsui refresh and admission corrections

All three catalogues now extend the local normalized data through October 2026, starting July 2015:

| Source | Accepted normalized output | Source limitation |
| --- | --- | --- |
| [Water quality](https://data.taipei/dataset/detail?id=dd7001c8-7a87-4294-a52a-e2c14bc49d88) | 1,904 records, 136 months | Official indexed titles recover previously unlabelled periods. The March CSV is retained as raw evidence but superseded by its official JSON edition to avoid duplicate observations. |
| [Weather](https://data.taipei/dataset/detail?id=d58d2528-a453-4ffc-b231-fd3f4ef24b34) | 4,110 daily records, 135 months | August 2017 excluded: the official CSV and API repeat August 21 with conflicting values. Dates are not invented or selected arbitrarily. |
| [Operations](https://data.taipei/dataset/detail?id=e6189636-9972-4c65-8a8b-5607a867c6be) | 4,083 daily records, 134 months | February 2025 includes January 29–31, and April 2026 includes March 31. Both inconsistent monthly resources are excluded whole, retaining raw evidence. Correct official titles also supersede obsolete local discovery labels; non-daily summary rows are omitted. |

Source-quality notices in the existing panels show coverage, exclusions and any incomplete months. Entirely empty short-month padding is omitted without filling measurements. Historical raw files remain unchanged. Six water, six operation and 134 weather API responses were newly acquired; 130 water, 130 operation and one weather legacy input remain retained. Existing historical inputs were not all independently reacquired. Exact new API bytes and catalogue HTML are retained under `source-bytes/`, including the rejected weather response. `npm run data:verify:feitsui-sources` verifies newly acquired original-byte hashes and converter-envelope equivalence. The two operation exclusions come from retained historical inputs, so acquisition-index counts and admitted observation-month counts differ.

## Verification

Baseline exact Git Bash `./init.sh` passed with 105 tests, TypeScript, root/Pages builds and zero dependency advisories. Final exact `./init.sh` passed installation, all offline conversions and source verifiers, 128 tests plus TypeScript, and both root/Pages builds. Final tests and both builds also passed after the English district-label containment correction. Existing shared main-bundle size advice remains (~793 kB); the new panel is deferred (~14.8 kB / 6.1 kB gzip).

Production Edge verification passed 89 existing navigation/offline checks, including all 25 destinations, plus 31 new checks covering English/Chinese at 320/390/1440px, independent direct-entry loading, filters, pagination, actual CSV downloads, retained language/filter state, visible retry and previously unvisited modules offline. Map tiles were stubbed; no performance or external-map availability conclusion is made. The legacy suite now waits for source-quality admission before measuring Explorer requests, and derives module counts from the navigation catalogue.

Evidence: [`tests.txt`](evidence/water-expansion/tests.txt), [`browser-results.json`](evidence/water-expansion/browser-results.json), [`legacy/browser-results.json`](evidence/water-expansion/legacy/browser-results.json), and the four English panel screenshots under `docs/evidence/water-expansion/`. New browser checks run with `PLAYWRIGHT_MODULE_PATH` pointing to an existing bundled Playwright: `npm run test:water-expansion-browser -- --pages` after a Pages build. No browser dependency was installed into this repository. Independent source review found and corrected metadata-only provenance acceptance; regression tests now reject altered resource/page/title identities while retaining the previous snapshot.
