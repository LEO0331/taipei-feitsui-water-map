# Session Progress Log

## Current State

**Last Updated:** 2026-11-13
**Session ID:** security-audit-fixes
**Active Feature:** none

Branch `codex/security-audit-fixes` is based on published main `b672435` and contains the four security audit fixes described in the November 13 entry below. Production deployment remains pending until the branch is merged into main.

### 2026-11-02 — Publication loading follow-up

- Dedicated current-main branch; original user checkout preserved. Prior audit PR #9 is merged; this follow-up remains Draft-only.
- Fourteen existing inactive panels lazy-loaded behind a content Suspense boundary; navigation and original data/analysis remain unchanged. Build-time hashed precache retains offline modules, including unvisited map/chart panels; only same-origin build assets ignore Origin header variance.
- Cold default JS 1,062,202 → 788,207 bytes (25.8% lower); gzip estimate312,689 →235,238 (24.8% lower). Preparedness and river-policy entry bytes also decrease. Background PWA precaching downloads all assets for offline support. Remaining788kB shared map/chart warning deferred without suppressing it.
- npm ci, offline conversion,98 tests+TypeScript, root/Pages builds pass; full/production audits0. Regression verifies strict cache matching stays intact for data/external origins. Exact browser gate passes85/85 with zero errors, retains chart/map assertions with locator readiness and tests bilingual responsive navigation plus offline modules.
- Identical before/after offline native-tab checks on archived main and final build passed English1440/Chinese390, previously unvisited river-ecology map and clear-water chart. No source fetch, raw/generated data change, dependency change or analytical inference.
- See docs/publication-loading-followup.md and external audit logs for measurements, actual checks and remaining limitation. Next: review the new Draft PR without automatic merge/deployment.

## Status

### What's Done

- [x] Static Vite/React/TypeScript/Leaflet app exists with bilingual UI.
- [x] Local data conversion supports the uploaded Big5 CSV and fetched API JSON resources.
- [x] Generated public data currently contains 1,764 records across 126 periods.
- [x] GitHub Pages workflow exists and Pages-mode build is configured for `/taipei-feitsui-water-map/`.
- [x] Initial harness files were generated: `AGENTS.md`, `feature_list.json`, `progress.md`, `session-handoff.md`, `init.sh`.
- [x] Code review fix pass completed for app runtime behavior, chart semantics, search, and fetcher robustness.
- [x] AI slop cleanup pass completed with regression tests first.
- [x] Hydrometeorological context feature completed while keeping the water-quality map as the main product.
- [x] Hydromet code-review follow-up completed: removed obsolete table code and added weekday/weekend plus date-range filters.
- [x] Reservoir operation context feature completed with static fetch/convert scripts, operation tab, combined dashboard, and table modes.
- [x] Taipei river-water module completed as a separate domain with four years of Big5 CSV data.
- [x] Taipei pumping-stations module completed with local UTF-8-SIG source, TWD97-to-WGS84 conversion, map markers, filters, nearby lookup, directory, charts, and interpretation limits.
- [x] Feitsui Carlson trophic state index module completed with annual CTSI conversion, summaries, charts, table, and no-map interpretation limits.
- [x] Extended the existing Feitsui reservoir-operation module with canonical `feitsui_reservoir_operation_monthly_reports` outputs, yearly summaries, optional local CSV ingestion, neutral classifications, and operation-specific filters; it remains a no-marker static-data module.

### What's In Progress

- [x] Tailor and validate the harness for this repository.
  - Details: Replaced generic placeholders with project-specific scope rules, feature state, verification flow, and handoff notes.
  - Blockers: None.

### What's Next

1. Review the pushed closure-fix branch; this scope does not create a PR, merge or deploy.
2. Further map/chart bundle partitioning is deferred; station coordinates require authoritative verification before any change.

## Blockers / Risks

- [ ] Station coordinates are intentionally missing until verified sources are added; map markers will not appear yet.
- [ ] Production build succeeds but Vite reports a large JS chunk from map/chart libraries.
- [x] Current full and production npm audits report zero vulnerabilities; older advisory counts below are historical.

## Decisions Made

- **Keep harness minimal**: Use root `AGENTS.md`, JSON feature state, a progress log, one init script, and one handoff file.
  - Context: This repo is a small static app; a larger multi-agent process would add overhead.
  - Alternatives considered: Deeper docs tree and benchmark reports; deferred until there is a recurring agent failure to solve.
- **Full verification includes Pages build**: `GITHUB_PAGES=true npm run build` is part of the harness.
  - Context: Deployment depends on correct subpath URLs.
  - Alternatives considered: Local-only build; insufficient for GitHub Pages changes.
- **Trend charts aggregate by month**: Dashboard trend charts now average the records passed into each chart by period.
  - Context: A single line over all station rows connected unrelated stations within the same month and could mislead users.
  - Alternatives considered: Multi-line per-station chart; deferred because it would add visual density and needs legend/selection design.
- **Fetcher tolerates partial resource failures**: `npm run fetch:data` records failed resource fetches in `resource-index.json` and continues.
  - Context: A single Taipei Open Data resource failure should not abort a full 135-resource refresh.
  - Alternatives considered: Fail-fast; too brittle for public data refreshes.
- **Cleanup stayed utility-focused**: The pass avoided splitting `src/App.tsx` into many files.
  - Context: The highest-risk slop was untested data behavior and duplicated utility/UI lists, not component boundaries.
  - Alternatives considered: Larger component extraction; deferred to avoid broad churn without design need.
- **Hydromet remains supporting context**: The title stays `台北翡翠水庫水質地圖`; hydromet data is shown in charts/tables and combined context only.
  - Context: Hydrometeorological rows are daily weather-station observations, not water-quality station records.
  - Alternatives considered: Adding hydromet to the map by default; rejected because coordinates are not verified.
- **Combined dashboard avoids causal claims**: It shows the comparison title and non-causation notice even when no shared period exists.
  - Context: Current fetched hydromet sample is 2026-01; water-quality data may not have a matching month in local resources.
  - Alternatives considered: Hiding the combined dashboard; rejected because the notice is required.
- **Hydromet daily filters are shared**: The hydromet charts and table use the same period, weekday/weekend, and ISO date-range filter state.
  - Context: The request calls out hydromet date range and weekday/weekend filters; filtering only the table would make charts disagree.
  - Alternatives considered: Native `type=date`; rejected after browser verification because plain controlled ISO text inputs update reliably and remain mobile-friendly.
- **Operation data stays contextual**: Operation records are shown in cards, charts, table rows, and combined comparisons, not on the station map.
  - Context: Operation rows are daily reservoir-operation observations, not water-quality station records.
  - Alternatives considered: Adding operation markers; rejected because the dataset has no station coordinates and the product remains a water-quality map.
- **River water quality stays separate**: River records use their own tab, filters, summaries, table, and optional location file.
  - Context: River and reservoir records have different sources, monitoring purposes, stations, fields, and value qualifiers.
  - Alternatives considered: Merging river rows into the reservoir table; rejected because it would erase source/type boundaries.
- **Support-to-TWC data is aggregated monthly**: The official annual CSVs contain daily `MM月DD日` rows, so conversion sums source water-volume values into monthly records for the requested statistics module.
  - Context: The dataset title and requested UI are monthly statistics, while source files are annual daily rows.
  - Alternatives considered: Rendering daily rows directly; rejected because it would contradict the module semantics and requested monthly/annual comparisons.
- **Park water-safety coordinates are defensive**: The official description says TWD97, but current CSV resources mostly contain WGS84-like longitude/latitude values.
  - Context: Leaflet must receive WGS84, and rendering raw TWD97 would put markers in the wrong place.
  - Alternatives considered: Forcing all coordinates through TWD97 conversion; rejected because the current source values are already WGS84-like.
- **Clear-water quality is table-first**: The treatment plant clear-water CSV has no official coordinates, so the module uses filters, charts, a quality matrix, and a long-format table instead of generated map points or nearby lookup.
  - Context: The source is a wide quality table by test item and site column.
  - Alternatives considered: Geocoding treatment plants or inferring site positions; rejected because it would create coordinates outside the dataset and blur source-field honesty.
- **Business key metrics are operations KPIs, not water-quality or finance advice**: The business CSV has department-wide monthly supply, user, staffing, and financial fields with no location fields.
  - Context: The module belongs beside water support and clear-water context, but it should not be merged into quality or map workflows.
  - Alternatives considered: Adding map bubbles or performance rankings; rejected because the source has no spatial fields and the dataset is not an audit/rating source.
- **CTSI is annual trophic-state context**: The Carlson trophic state index dataset is shown through cards, charts, and a table, not map markers.
  - Context: The source has annual year, CTSI, and trophic indicator fields but no coordinates, stations, addresses, or facility points.
  - Alternatives considered: Geocoding or tying CTSI to reservoir map points; rejected because it would invent spatial precision and blur annual trophic-state context with station-level monthly water-quality records.

## Files Modified This Session

- `AGENTS.md` - Project-specific agent startup, scope, and done rules.
- `feature_list.json` - Current feature state and next scoped work.
- `progress.md` - Restartable session status.
- `session-handoff.md` - Next-session handoff template populated for current repo.
- `init.sh` - Standard verification entrypoint.
- `src/App.tsx` - Runtime resilience and corrected trend chart aggregation.
- `src/utils/waterQuality.ts` - Search terms for Chinese/English parameter and group labels.
- `scripts/fetchFeitsuiWaterResources.ts` - Per-resource fetch failure recording.
- `tests/waterQuality.test.ts` - Regression coverage for parser, filters, summary, and comparison behavior.
- `package.json` - Unit-test script added to `npm test`.
- `scripts/fetchFeitsuiHydrometResources.ts` - Local hydromet API fetcher.
- `scripts/convertFeitsuiHydromet.ts` - Hydromet conversion to static JSON.
- `src/types/hydromet.ts` and `src/utils/hydromet.ts` - Hydromet models and utilities.
- `tests/hydromet.test.ts` - Hydromet parser and aggregation regression tests.
- `src/App.tsx` - Monitoring tabs, hydromet dashboard, combined dashboard, and table modes.
- `src/data/i18n.ts` - Hydromet and tab translations.
- `src/App.tsx` - Hydromet weekday/weekend and date-range filters; obsolete table component removed.
- `src/data/i18n.ts` - Hydromet filter label translations.
- `src/types/operation.ts` and `src/utils/operation.ts` - Operation data models, parsing, aggregation, and period join utilities.
- `scripts/fetchFeitsuiOperationResources.ts` and `scripts/convertFeitsuiOperation.ts` - Operation raw-data fetch and static JSON conversion.
- `tests/operation.test.ts` - Regression tests for operation date/value parsing, aggregation, and combined joins.
- `src/App.tsx` and `src/data/i18n.ts` - Operation tab, charts, combined dashboard labels, and table modes.
- `public/sw.js` and `README.md` - Operation static-data cache and documentation.
- `src/types/riverWaterQuality.ts` and `src/utils/riverWaterQuality.ts` - River value semantics, records, summaries, and parser.
- `scripts/fetchRiverWaterQuality.ts`, `scripts/convertRiverWaterQuality.ts`, and `scripts/buildRiverWaterQualitySummary.ts` - River local source workflow and static outputs.
- `src/RiverWaterQualityPanel.tsx` - Bilingual river filters, cards, charts, optional verified map, and records table.
- `tests/riverWaterQuality.test.ts` - ND, missing, scientific notation, and ROC-year regression checks.
- `src/types/twcSupport.ts` and `src/utils/twcSupport.ts` - Support-to-TWC models, date/volume parsing, derived metrics, and summaries.
- `scripts/fetchTaipeiWaterSupportTwcMonthlyStatistics.ts`, `scripts/convertTaipeiWaterSupportTwcMonthlyStatistics.ts`, and `scripts/buildTaipeiWaterSupportTwcSummary.ts` - Official annual CSV fetch, daily-to-monthly conversion, and static summary generation.
- `src/TwcSupportPanel.tsx` - Bilingual support-to-TWC filters, cards, charts, data table, and no-coordinate/data-limit notices.
- `tests/twcSupport.test.ts` - Date parser, missing value, share, rolling-total, and year-over-year regression coverage.
- `src/types/parkWaterSafety.ts` and `src/utils/parkWaterSafety.ts` - Park water-safety models, classification, district/park parsing, coordinate handling, and summaries.
- `scripts/fetchParkWaterSafetyEquipment.ts`, `scripts/convertParkWaterSafetyEquipment.ts`, and `scripts/buildParkWaterSafetyEquipmentSummary.ts` - Official district CSV fetch, static conversion, and summary/report updates.
- `src/ParkWaterSafetyPanel.tsx` - Bilingual map layer, filters, nearby lookup, charts, directory, and safety disclaimers.
- `tests/parkWaterSafety.test.ts` - Facility classification, district/park parsing, and coordinate regression checks.
- `src/types/clearWaterQuality.ts` and `src/utils/clearWaterQuality.ts` - Treatment plant clear-water models, site mapping, parser, standard comparison, detection status, and summaries.
- `scripts/fetchTreatmentPlantClearWaterQuality.ts`, `scripts/convertTreatmentPlantClearWaterQuality.ts`, and `scripts/buildTreatmentPlantClearWaterQualitySummary.ts` - Local/official CSV workflow, wide-to-long conversion, static outputs, and report/dashboard updates.
- `src/ClearWaterQualityPanel.tsx` - Bilingual filters, cards, charts, quality matrix, table, and no-coordinate/data-limit notes.
- `tests/clearWaterQuality.test.ts` - ROC period, standard-limit, numeric, test-item, comparison, and detection-status regression checks.
- `src/types/tapWaterBusiness.ts` and `src/utils/tapWaterBusiness.ts` - Business KPI models, ROC month parser, numeric parser, derived ratios, change metrics, rolling sums, and summaries.
- `scripts/fetchTapWaterBusinessKeyMetrics.ts`, `scripts/convertTapWaterBusinessKeyMetrics.ts`, and `scripts/buildTapWaterBusinessKeyMetricSummary.ts` - Local/official CSV workflow, Big5 conversion, static outputs, and report/dashboard updates.
- `src/TapWaterBusinessPanel.tsx` - Bilingual operations KPI filters, cards, charts, table, and interpretation/no-map notes.
- `tests/tapWaterBusiness.test.ts` - ROC month, numeric parsing, derived ratio, change, and rolling-window regression checks.
- `src/types/carlsonTrophicStateIndex.ts` and `src/utils/carlsonTrophicStateIndex.ts` - CTSI models, ROC-year parser, category parsing, trends, rolling average, and summaries.
- `scripts/fetchCarlsonTrophicStateIndex.ts`, `scripts/convertCarlsonTrophicStateIndex.ts`, and `scripts/buildCarlsonTrophicStateIndexSummary.ts` - Local/official CSV workflow, annual conversion, static outputs, and report/dashboard updates.
- `src/CarlsonTrophicStateIndexPanel.tsx` - Bilingual annual CTSI filters, cards, charts, data table, and no-map/data-limit notes.
- `tests/carlsonTrophicStateIndex.test.ts` - ROC year, CTSI numeric, category, trend, rolling-average, and summary regression checks.

## Evidence of Completion

- [x] Harness validation: `validate-harness` scored 100/100 overall with 5/5 in instructions, state, verification, scope, and lifecycle.
- [x] Full harness verification: `./init.sh` passed.
- [x] Data conversion: `npm run convert:data` converted 1,764 records across 126 periods.
- [x] Tests pass: `npm test` / `tsc --noEmit` passed.
- [x] Production builds pass: `npm run build` and `GITHUB_PAGES=true npm run build` passed.
- [x] Production audit: `npm audit --omit=dev` found 0 vulnerabilities.
- [x] Browser runtime check: app loaded with 126 period options and no console errors; Chinese search for `水庫表水` returned 5 reservoir-surface rows; `濁度` returned 14 latest-month rows.
- [x] Cleanup verification: `./init.sh` passed with 5 unit tests.
- [x] Harness validation after cleanup: 100/100.
- [x] Hydromet verification: `npm run fetch:hydromet` fetched/reused 1 resource; `npm run convert:data` produced 31 hydromet records and 1 hydromet period.
- [x] Current full verification: `./init.sh` passed with 10 unit tests, local build, and Pages build.
- [x] Browser smoke: hydromet tab showed 8 summary cards and daily charts; combined dashboard showed the non-causation notice; data table switched to 31 hydromet daily rows; English tab labels worked.
- [x] Code-review follow-up verification: `npm test` passed with 10 tests; `npm run build` passed; final `./init.sh` passed; `npm audit --omit=dev` found 0 vulnerabilities; harness validation scored 100/100.
- [x] Hydromet filter smoke: weekend range `2026-01-10` to `2026-01-18` returned exactly `2026-01-10`, `2026-01-11`, `2026-01-17`, and `2026-01-18` with 0 console errors.
- [x] Operation conversion: `npm run fetch:operation` fetched or reused 130 resources; `npm run convert:operation` generated 3,961 daily records across 130 periods.
- [x] Operation tests/build: `npm test` passed with 14 tests; `npm run build` passed with the known Vite chunk-size warning.
- [x] River conversion: 768 records from four Big5 files; 9 rivers, 16 stations, 48 year-month periods, and 0 unparsed values.
- [x] River tests/build: `npm test` passed with 16 tests; `npm run build` passed with the known Vite chunk-size warning.
- [x] River browser smoke: Chinese tab loaded 13 cards and 768 rows; 2026 + 新店溪 filtered to 12 rows; ND values remained visible; English labels worked; mobile body width stayed within 390px; 0 console errors.
- [x] Final river verification: plain `./init.sh` passed under the harness-selected Node 22; production audit found 0 vulnerabilities; harness validation remained 100/100.
- [x] Support-to-TWC conversion: fetched 11 official Big5 annual CSV resources and generated 127 monthly records from daily source rows.
- [x] Support-to-TWC verification: `npm test` passed with 22 tests, `npm run build` passed, full `./init.sh` passed including Pages build, `npm audit --omit=dev` found 0 vulnerabilities, and `git diff --check` passed.
- [ ] Support-to-TWC browser smoke: not completed because Playwright browsers are not installed locally and system Chrome launch was blocked in this sandbox.
- [x] Park water-safety conversion: fetched 11 official district/area CSV resources and generated 156 records, 155 valid-coordinate markers, 11 districts, and 48 parsed parks.
- [x] Park water-safety tests/build: `npm test` passed with 25 tests; `npm run build` passed with the known Vite chunk-size warning.
- [x] Park water-safety final verification: full `./init.sh` passed including conversion, 25 tests, local build, and Pages build; `npm audit --omit=dev` found 0 vulnerabilities; `git diff --check` passed.
- [ ] Park water-safety browser smoke: not completed because this sandbox still has no usable local Playwright/Chrome browser.
- [x] Clear-water conversion: uploaded UTF-8-SIG 115年4月 CSV generated 568 normalized records from 71 test items across 8 treatment plant / water-source columns.
- [x] Clear-water final verification: `npm run data:fetch:clear-water-quality -- --force` fell back to the local uploaded CSV when the Taipei page resource URL was not parseable; `npm run data:convert:clear-water-quality` generated 568 records; `npm test` passed with 30 tests; `./init.sh`, `npm run build`, `GITHUB_PAGES=true npm run build`, `npm audit --omit=dev`, and `git diff --check` passed.
- [x] Business KPI conversion: uploaded Big5/CP950 `11504業務關鍵數據.csv` generated 48 monthly records covering `2022-05` through `2026-04` with 0 conversion warnings.
- [x] Business KPI final verification: `npm run data:fetch:tap-water-business -- --force` fell back to the local uploaded CSV when the Taipei page resource URL was not parseable; `npm run data:convert:tap-water-business` generated 48 records; `npm test` passed with 34 tests; `./init.sh`, `npm audit --omit=dev`, and `git diff --check` passed.
- [x] CTSI baseline verification: `./init.sh` passed before edits.
- [x] CTSI conversion: `npm run data:fetch:ctsi` reused 1 local CSV fallback and `npm run data:convert:ctsi` generated 14 annual records covering 2012-2025.
- [x] CTSI tests/typecheck: `npm test` passed with 38 tests.
- [x] Sedimentation basin conversion: uploaded UTF-8-SIG `沉砂池OK.csv` generated 67 sedimentation basin records across 8 districts; all 67 source TWD97-TM2 coordinates converted to valid WGS84 reference points, with 1 duplicate coordinate pair preserved and reported.
- [x] Sedimentation basin verification: `npm test` passed with 40 tests; `npm run build` passed with the known Vite chunk-size warning.
- [x] Sedimentation basin final verification: `npm run data:fetch:sedimentation-basins` reused the local uploaded CSV; full `./init.sh` passed including convert:data, 40 tests, local build, and Pages build.

- [x] Operation-report compatibility verification: `npm test` passed with 41 tests; `npm run data:convert:feitsui-operation-reports` generated 3,961 records across 130 periods and all canonical outputs; `npm run build`, `GITHUB_PAGES=true npm run build`, and `git diff --check` passed.
- [x] Reservoir sedimentation surveys: normalized 39 official Feitsui survey rows (initial capacity through ROC 114 / 2025) to local static JSON. Added a standalone no-marker dashboard with filters, metric switching, charts, pagination, filtered CSV export, source/derived separation, and data-quality notes. `npm test` passed with 42 tests; `npm run build` passed with the existing chunk-size warning. `init.sh` is unavailable in this Windows session because the Bash service is access-denied; equivalent npm commands were used.

## Notes for Next Session

Start with `AGENTS.md`, then `feature_list.json`, then this file. Do not call `npm run fetch:data` unless refreshing Taipei Open Data is part of the task because it rewrites many raw JSON files.


## 2026-10-19 — Issue 7 / feat-021 complete

- Branch: codex/heavy-rain-preparedness-review; baseline main bdbfbda, clean before task.
- Read project harness and task; baseline 43 tests/typecheck plus normal and Pages builds passed. System Bash init.sh returned E_ACCESSDENIED, Git Bash also could not launch; exact equivalent npm steps ran successfully.
- Audited only five selected official resources; original KML bytes/hashes preserved. Existing infrastructure bytes matched official downloads; no repository-wide fetch ran.
- Snapshot sha256-d67edc57254ee273: 88 pumping /73 2026 machinery /67 basin records; 9 official reference polygons; 695 historical observations with44 exclusions. Coverage1991-06-19..2025-10-19 differs from catalogue metadata and is disclosed. No contact or household attributes published.
- District/category candidates, explicit independent-gap tiers, deterministic ranking, capacity5/10/custom/unlimited, balanced/flood scenarios, fixed-scope comparison and JSON/CSV briefings. A requires an official flood-prone designation and2 independent gaps; history alone stays B.
- Lazy bilingual module directly accessible via #preparedness. Direct opening skips legacy data loads; switching back to existing modules loads normally. Source provenance and temporal coverage, explanations, conservative map evidence filters, no-tiles view, error/retry and minimized exports included. PWA uses network-first decision snapshot with prior-version offline fallback.
- Final verification: npm ci; npm run convert:data; npm test (65 passing +tsc); npm run build; Pages build; git diff --check all passed. Targeted GIS/decision/cache tests included in65. No lint script exists; tsc and whitespace checks ran. npm audit --omit=dev:0 vulnerabilities. npm ci reports6 existing development advisories (1low,1moderate,4high); dependencies/lockfile unchanged. Existing large bundle warning remains.
- Browser: Chinese/English,390x844 mobile (scrollWidth375 <=390), scenario5 vs10/unlimited, custom0 rejected, filter/map/table state, candidate explanations, JSON/CSV actual downloads,503 failure and successful retry, legacy pumping88-record tab and return, no fresh-tab console errors. Screenshots and detailed evidence: docs/evidence/verification.md.
- Simplifications: one cohesive123.7KB snapshot, allowlisted public fields, pure decision logic, no new dependencies, backend, inferred centroids, rainfall scoring or proximity service joins.
- Real cap5: gaps-first12 questions across2 districts; balanced15 questions across5 districts (same snapshot and assumptions). These are repeated candidate-specific documentary questions, not unique citywide failures or risk measures.
- Limits: reference geography covers only北投/士林; strict default excludes limited historical aggregates; permissive includes admitted observations. Current operating condition remains unknown. Catchment mapping/rainfall intentionally excluded.
- Historical progress preserved. Generated timestamp/path/floating-point churn outside this feature was restored after verification. Vite must be stopped for atomic snapshot replacement on this Windows machine because its watcher may hold a rename-blocking handle.

- Final cross-check: Git attributes preserve selected raw source bytes; restored official CRLF machinery bytes in Git. Projected coordinates round to8 decimals for cross-platform determinism; no original WGS84 values altered. Targeted conversion,65 tests/typecheck and both builds reran after this change.

## 2026-10-27 — Policy #13 / feat-022

- Baseline main94b460758bda198bd1b83a0e7839814a944898ec fetched; branch codex/river-water-longitudinal-policy-13. Baseline65 tests+tsc and both builds passed. System Bash/sandbox npm initially failed; repaired via authorized npmci and installed GitBash. Final actual GitBash ./init.sh passed npmci,conversion,92tests+tsc,normal+Pages builds.
- Independently audited four annual resources plus official station/RPI HTML. Retained exact original bytes and immutable source manifests, explicit --refresh staging and offline exact-hash --accept. Historical inputs preserved.768published vs720observed; old edition actually656observed;2026new+64. October16pending; Nov-Dec32future excluded.10684exact/1571censored/7185---/1296blank cells; no imputation.
-15current label matches/1unmatched青礜溪vs菁礐溪; no assumed alias, historical physical continuity or coordinates.460complete four-input rows, zero admitted RPI due precision/rounding/common-event evidence. StrictModeB0; limited823descriptive windows/7239indicator pairs; C unavailable.
- ModeA736eligible (A46/B690/C0),5/10/all×two strategies; actual ID overlap and changed-population sensitivity retained. Immutable snapshot sha256-212d8dfb4b965163b6ff0edbb87765e87d933eac994f8d120de9d7b15a29dc81 exactly rebuilds twice,7,016,489bytes/310,227gzip. Source/byte/schema/qualifier/eligibility/replay checks fail closed.
- Lazy #river-policy English/Traditional Chinese dashboard, local-only static loading, source/coverage/qualifier audits, missing-value chart gaps, evidence gates, filters/scenarios, safe bounded JSON/CSV. No dependencies/backend/Policy14 or changes to heavy-rain conclusions. Final clean browser console zero errors/warnings; bothlanguages fivewidths320..1440 no documentoverflow, captions/labels/focus, downloads, failure/retry, legacyriver/preparedness/reservoirnavigation verified. Visualverdict93pass.
- Independent review findings fixed: futuremalformed/negative cells no longer hide as placeholders; ModeB exports retain paired and nonpaired qualifiers; capacity sensitivity label names actual transition. Shared scenario summaries reference candidates rather than duplicate objects.
- Delivery and all30 requested findings: docs/river-water-policy-delivery.md; fullcounts/IDs/hashes docs/river-water-policy-results.json; source/methodology/Chinese reports and logs/screenshots under docs/evidence/river-water-policy. Largest final all-modeCSV6,299,507bytes<12MiB. FinalPages lazyJS57,635bytes/19,683gzip; oldlargeinitialbundlewarning remains. PureNode timings are explicitly local, not browserbenchmarks.
- Fullinit generated unrelated timestamp/path/line-ending/projection churn; restored existing public/data tracked files after verification. Scoped source/snapshot audit still passes. No new stationpins. Unknown commissioning/history/methods, incomplete RPI contract and no causal/regulatory evidence remain explicit limitations.
- PR delivery blocked after implementation push a939dc3: GitHub connector403; automatic approval review rejected credential-helper and browser alternatives pending explicit authorization. Neither fallback executed; no credential access and no PR creation. Existing code/data verification complete, no merge. See delivery report for comparison link and ready PR text. Need explicit permission to use already signed-in GitHub browser for this exact PR, or user can create manually.

### 2026-10-29 — Optional Civic Explorer (feat-023)

- Implemented on `codex/feitsui-civic-explorer`, Draft PR delivery only; no merge. The original dashboard remains default.
- Extracted existing NavigationCategory/MonitoringTab catalogue unchanged; five hubs and all 21 module labels/targets derive from that single source, including Chinese/English keyword search.
- Adapted MIT Portfolio v3.0.1 / Real Estate SVG/CSS native-button/list patterns with attribution. Lazy chunk, responsive panel, 44px targets, reduced motion, keyboard focus, complete list and chunk-failure fallback. Dashboard stays mounted during Explorer visits, preserving filters and selected module. Both evidence hash entries and existing lazy panels retained.
- Verification: exact Git Bash ./init.sh passed npm ci (0 vulnerabilities), offline conversion, 95 tests + TypeScript, root and Pages builds. Final focus repair rechecked with npm test, both builds and 83 passing production Edge browser checks; zero unexpected errors. Reviewed all 21 targets plus maps/charts/table, bilingual search, 320/390/768/1440px, focus and repeated failed-chunk reopening. git diff --check passed.
- Baseline/final Pages main JS: 1,059,956 → 1,062,151 bytes (gzip 311,799 → 312,687). Optional Explorer: JS 5,623 / 2,612 gzip; CSS 5,605 / 1,651 gzip. Initial application data requests remain 36 / 1 / 2 for default / preparedness / river-policy; opening Explorer adds zero.
- Data conversion outputs restored after harness; no datasets, scientific calculations, policy rules, exports, source metadata or dependencies changed. Baseline rebuilt from beedd7e with committed public assets.
- PASS_WITH_LIMITATIONS: existing >500kB main-bundle advisory persists; service-worker pre-cache behavior unchanged and isolated from request measurements. Edge emulated mobile only; no physical mobile, independent screen-reader or hosted offline-upgrade audit. No PR CI workflow is configured (Pages workflow only runs main pushes/manual dispatch).
- Full report, attribution, screenshots, exact browser results and bundle measurements: docs/civic-explorer-delivery.md and docs/evidence/civic-explorer/.
# 2026-11-02 — Seven-repository audit: operation number formatting

- Audited refreshed origin/main `8c9ea75cdada1f320c19593e544dee787376629f` in an isolated worktree; original checkout and its branch preserved.
- P1 verified: the zero-decimal formatter removed significant integer zeros. February 2026 inflow `31625100` displayed/exported `316251`, and outflow `48527100` displayed/exported `485271`; zero displayed empty.
- Moved the existing UI formatter to `src/utils/presentation.ts` for direct regression coverage and restricted zero trimming to the fractional portion. Cards, daily/monthly tables and CSV exports share it. No analytical rules or data changed.
- Verification: npm ci; offline npm run convert:data; baseline 95 tests and final 97 tests plus tsc; normal and GITHUB_PAGES=true builds; git diff --check. All passed. npm audit and npm audit --omit=dev: zero vulnerabilities.
- Conversion produced only timestamps, local absolute paths and floating-point projection last-bit churn; reviewed and restored all generated outputs. Raw sources, generated data, lockfile and calculations remain unchanged.
- Actual Edge production checks: English/Chinese at 390/1440px, corrected February cards, table values and downloaded monthly CSV all passed with zero page errors. Evidence is outside the repository under `D:/Practice/audit-results/taipei-feitsui-water-map/`.
- Existing npm run test:browser fails both before/after at its immediate operation-chart count assertion after 63 passing checks. The formatter does not affect chart rendering. An external audit copy with only chart-render waits passes all 83 navigation checks with zero browser errors, confirming the assertion timing issue. The exact supported-command failure remains a verification limitation; repository browser harness unchanged.
- Remaining P3: existing 1.06 MB JS chunk warning; coordinate/source/scientific limitations remain intentional. Draft PR only; no merge or deployment requested.
## 2026-11-13 — Security audit remediation

- Based the repair on current `origin/main` (`b672435`) to retain its deferred map loading and cache ownership fixes. The remote audit branch had already been deleted.
- Removed the four unused contact/source fields from both public machinery files. All 73 records and points, their ordering, and remaining fields match the baseline. Kept exact official raw files for source verification. Existing Git history still contains earlier copies.
- The worker refreshes the two machinery files through existing post-load precache requests, with HTTP cache reload for those two URLs. Legacy CSV text protection runs when a user downloads an export. Pages deploy permissions are job-scoped and the remaining Actions use pinned commit SHAs.
- The three manual refresh commands reject invalid or oversized responses and validate CSV before replacing the local file. Fixture tests verified that failed refreshes leave prior CSV and metadata bytes intact.
- Isolated `npm ci` reported zero known vulnerabilities. Both conversions, 105 tests and TypeScript, root/Pages builds, and the 85-check production browser suite passed. The suite uses stubbed map tiles and does not establish production map latency.

## 2026-12-03 — Taipei Open Data suitability review (research only)

- User requested research without implementation. Latest local commit is `3869395` (2026-11-13); no app, dependency, raw data or generated data changes made. No feature status changed.
- New-to-dashboard shortlist: [district sewage connections](https://data.taipei/dataset/detail?id=b84b1ca7-90ca-4f1a-a9a5-e706c04dcda2), CSV updated November 18; district connection counts/rates could extend Water Services. The catalogue end date is not a verified observation month or proof of downloadable history.
- [Monthly environmental statistics](https://data.taipei/dataset/detail?id=0ca1226a-14e3-428c-ba60-7064e66b0003), catalogue updated November 27, advertises coverage through October 2026; sewer connection/treatment rates could add citywide context. River BOD aggregates overlap conceptually with existing river monitoring; do not treat them as independent evidence or ingest unrelated air fields.
- Existing-source refresh: [Feitsui hydromet](https://data.taipei/dataset/detail?id=d58d2528-a453-4ffc-b231-fd3f4ef24b34) has an October CSV published November 16, versus local January-only coverage. [Water quality](https://data.taipei/dataset/detail?id=dd7001c8-7a87-4294-a52a-e2c14bc49d88) and [operations](https://data.taipei/dataset/detail?id=e6189636-9972-4c65-8a8b-5607a867c6be) list October editions published November 6/10, versus local March/April endpoints; these predate the latest code commit but exceed local data coverage.
- Older optional additions: [groundwater monitoring](https://data.taipei/dataset/detail?id=39a1870f-5bd3-49e7-8058-19742b0a5aaa), October 16 edition, and [official leakage rates](https://data.taipei/dataset/detail?id=3712cb95-492a-480f-83b6-02e30f318868), September 2 edition. Neither is newly updated after November 13; official leakage is distinct from the dashboard's approximate unbilled-water metric.
- Read-only sibling-repository audit found no candidate UUID/title use for the four shortlisted/optional datasets. Excluded public-works statistics `b60ae44f-2c0e-4b9f-b76c-914db5213c78` (1999 map), direct drinking stations/fountains (bin map), bird/reptile surveys (zoo guide), and flood history/swimming hygiene (safety map). Dragonfly ecology already exists in this water dashboard.
- Verification: official catalogue pages and linked resource metadata inspected; CSV downloads/API inspection were inaccessible through available research tools, so content, actual period completeness and ingestion feasibility remain unverified. No claim of newly created datasets, exhaustive catalogue coverage or confirmed new measurement rows. Startup/build/conversion checks intentionally not run for this documentation-only research because conversion rewrites generated outputs. Research entries checked as valid JSON and with `git diff --check`.

## 2026-12-03 — feat-024 water-data expansion and refresh

- User authorized all identified suitable additions/refreshes, then explicitly requested commit and push. Work continued in `codex/security-audit-fixes`; no unrelated dashboard datasets, backend or live browser data API were added.
- Baseline exact Git Bash `./init.sh` passed with 105 tests and both builds. Sandbox Git Bash/network restrictions were resolved using authorized escalated execution. Native subagents owned independent source pipelines and the shared panel; root handled integration, audit, source verification and final delivery.
- Added four lazy bilingual modules under Water Services and the existing Explorer catalogue (25 destinations), each independently accessible by dataset-key hash. Source schemas, raw values, exact/censored/missing distinction, units, source rows, retrieval dates, hashes, notices and actual periods retained. Charts never substitute censored values or combine areas. District comparison excludes the city total; exports use existing spreadsheet-safe CSV protection.
- Actual accepted additions: sewer78 indicator values /13 areas /2026-10; wastewater1730 /346months /1998-01..2026-10; groundwater768 /48 published well-quarter rows /observed2023-Q1..2026-Q3 with48 Q4 blanks; leakage20 annual rows /2006..2025, latest9.98%. Distinct groundwater source well labels remain separate; early wastewater source zeros and rates above100% retained and explained.
- Feitsui refreshed/backfilled through2026-10: water1904 records/136months; weather4110daily/135months; operations4083daily/134months. Weather2017-08 duplicate dates and operations2025-02/2026-04 wrong-period dates excluded whole with raw evidence preserved and visible notices. Dataset-bound catalogue discovery replaces arbitrary UUID scanning; official indexed titles supersede obsolete labels; duplicate March water CSV excluded from normalized output. Historical raw files untouched.
- Seven newly accepted CSV source hashes verified;146 newly acquired Feitsui API evidence hashes/envelopes verified, with historical inputs explicitly retained rather than falsely described as freshly audited. Original bytes protected by Git attributes. Offline converters are included in standard startup; network refresh commands stay explicit. Failed acquisition, source schema/hash/identity validation preserves previous accepted inputs/snapshots; independent review prompted metadata-only provenance corruption tests.
- Final exact `./init.sh` passed npmci (0 advisories), offline conversions/verifiers,128 tests+TypeScript and root/Pages builds. Final tests and both builds reran after English district-label width correction. Browser verification passed89 existing and31 new checks: EN/ZH320/390/1440, all25 destinations, scoped direct-entry data loading, CSV downloads, pagination/search/empty state, language retention,retry,previously-unvisited modules offline; zero unexpected errors. Screenshots visually inspected. Browser suites use bundled Playwright and stub unrelated map tiles; no repository browser dependency added.
- Evidence and caveats: `docs/water-expansion-source-audit.md` and `docs/evidence/water-expansion/`. Existing ~793kB shared bundle advice remains; new panel deferred14.8kB. Source-history/alias/comparability limitations remain disclosed. Immutable river-policy/preparedness snapshots retain their original cutoffs and conclusions. Unrelated converter timestamp/path/coordinate-rounding churn restored after verification. No merge or production deployment performed; push targets the current feature branch.
