# Taipei Feitsui Water Map

[繁體中文](README.zh-TW.md)

A mobile-first bilingual Vite + React + TypeScript application for exploring Taipei public water, river, ecology, infrastructure, and preparedness datasets.

The browser reads only versioned local static JSON from `public/data`. Taipei Open Data retrieval happens in Node scripts under `scripts/`; the production app makes no live Taipei Open Data request.

## Use and limits

This is an exploration and transparency tool. It is not an emergency-response system, flood-warning service, real-time water-condition feed, drinking-water safety determination, asset-availability register, or engineering design tool.

Always read each module's source date and interpretation notice. In particular, historical ecology, sedimentation surveys, and preparedness machinery records must not be represented as current conditions.

## Modules

Navigation is grouped to keep the interface usable on desktop and mobile.

| Category | Modules |
| --- | --- |
| Overview | Feitsui water quality, combined context dashboard, data table |
| Reservoir | Hydrometeorology, reservoir operation, sedimentation surveys, Carlson Trophic State Index |
| Rivers & Ecology | Taipei river water quality, historical benthic species survey, historical amphibian survey, historical butterfly survey |
| Urban Water & Preparedness | Heavy-Rain Preparedness Decision Support, pumping stations, contracted storm machinery sites, sedimentation basins, park water-safety equipment |
| Water Services | Taipei Water support to Taiwan Water, clear-water quality, business KPIs, sewer connections, wastewater & river statistics, groundwater quality, official leakage rates |

### Water-services additions (December 2026)

Four independent, lazy-loaded panels use the existing bilingual filters, cards, charts, raw-value tables and filtered CSV exports. Direct links work at `/#sewer-connections`, `/#wastewater-statistics`, `/#groundwater-quality` and `/#leakage-rates` (prefix `/taipei-feitsui-water-map/` on GitHub Pages). Opening one directly loads its own static snapshot without loading the legacy reservoir/ecology datasets.

- **Sewer connections:** the accepted official CSV is an October 2026 snapshot of the city total and twelve districts. It is not a historical district series. The published connection rate is preserved; the three connection categories must not be combined to invent that rate.
- **Wastewater & river statistics:** monthly citywide sewer coverage, wastewater treatment rates and river BOD statistics. Historical literal zeros and rates above 100% are retained with source caveats. These aggregate river figures are not independent station measurements or evidence that sewer works caused water-quality changes.
- **Groundwater quality:** quarterly well observations retain source well names and detection limits. Empty published quarters remain missing; observation coverage ends at the latest quarter with reported results. No inferred sample dates, coordinates or drinking-water safety classifications are added.
- **Official leakage rates:** annual published leakage percentages are distinct from the business panel's approximate unbilled-water difference. The actual accepted file extends through 2025 even though the catalogue's coverage end date is older.

All four panels retain source URLs, retrieval dates, original-file SHA-256 hashes and row lineage. Censored and missing values are not plotted as exact measurements. Original bytes live under `data/raw/<module>/`; offline conversion verifies those bytes before generating `public/data/<module>/snapshot.json`. See the [source audit and verification](docs/water-expansion-source-audit.md).

Feitsui water quality, weather and operations now extend through October 2026. Source-quality notices disclose excluded months: weather August 2017 (duplicate dates), and operations February 2025 / April 2026 (dates outside the source month). Original evidence is retained; those gaps are not filled or presented as complete coverage.

### Important historical datasets

- **Feitsui Reservoir Sedimentation Surveys** (`reservoir_sedimentation_surveys`): periodic survey results from 1984–2025; not current usable storage, drought risk, dam safety, or a lifespan forecast.
- **Taipei Riverside Benthic Ecology** (`4cb2cb61-1b3f-4c0f-894b-353266b8a06b`): one-time historical survey records; the local extract covers 2014-05-28 to 2015-04-30.
- **Taipei Riverside Amphibian Ecology** (`a9228b5e-84fc-4781-916c-6c3e186b9f0c`): one-time historical survey records; the official survey coverage is 2012-08-01 to 2015-05-31. It does not represent current species distribution.
- **Taipei Riverside Butterfly Ecology** (`679ae4e4-0fc2-4ac5-8db0-bab87990ada4`): one-time historical survey records; the official survey coverage is 2012-08-01 to 2015-05-31. It does not represent current butterfly distribution or biodiversity condition.
- **Storm and Heavy-Rain Contracted Machinery Sites** (`storm_rainfall_rented_machinery_sites`): source-recorded preparedness sites, not a live deployment or equipment-availability tracker.

### Preparedness evidence review

Open **Urban Water & Preparedness → Heavy-Rain Preparedness Decision Support**, or use `/#preparedness` (`/taipei-feitsui-water-map/#preparedness` on GitHub Pages). The lazy-loaded module reads one static snapshot without loading the legacy reservoir/ecology datasets first. It compares documentary/field-review shortlists under limited capacity; it does not forecast flooding, certify readiness or recommend dispatch.

The audited inputs contain 88 pumping, 73 selected 2026 machinery and 67 basin records, plus nine official flood-prone reference polygons. Historical inundation has 695 admitted observations out of 739, spanning 1991-06-19–2025-10-19; its limited status excludes it from default strict analysis. Permissive analysis can admit its district aggregates. Missing operational evidence means unknown condition. Nearby assets do not establish drainage service. See the [Traditional Chinese MVP](docs/preparedness-decision-mvp.zh-TW.md), [exact methodology](docs/preparedness-decision-methodology.md) and [source audit](docs/preparedness-source-audit.md) for dates, exclusions, scenarios and reproduction.

## Data sources and processing

### Policy #13: river monitoring evidence review

Open **Rivers & Ecology → River Monitoring Evidence Review**, or `/#river-policy` (Pages: `/taipei-feitsui-water-map/#river-policy`). The lazy panel reads an independent immutable static snapshot and checks its exact SHA-256 before use.

The accepted 2023–2026 editions contain **768 published rows and 720 measurement-bearing rows** at the fixed 2026-10-27 cutoff. October has 16 pending empty rows; November–December contain 32 future placeholders. There are 460 complete four-indicator input sets, but research RPI remains unavailable pending verified precision/rounding and common-sampling evidence. Strict cross-year comparison is unavailable because historical physical station continuity is unverified. Limited same-label exact monthly pairs are explicitly descriptive. Review tiers concern documentary questions, not pollution severity or legal compliance.

Offline reproduction:

```sh
npm run data:audit:river-water-policy
npm run data:build:river-water-policy
npm run data:verify:river-water-policy
npm run data:report:river-water-policy
```

`npm run data:fetch:river-water-policy` is also offline by default. Use `-- --refresh` to stage a scoped network refresh, then inspect and accept the exact staged hash with `-- --accept=<sha256>`. Failed acquisition or validation retains accepted sources and the previous snapshot. Existing explorer inputs remain separate. See the [Chinese report](docs/river-water-policy-decision-mvp.zh-TW.md), [source audit](docs/river-water-policy-source-audit.md), [methodology](docs/river-water-policy-longitudinal-methodology.md) and [delivery evidence](docs/river-water-policy-delivery.md).

| Dataset area | Source / local pipeline |
| --- | --- |
| Feitsui water quality | `data/raw/feitsui-water/` → `convertFeitsuiWaterQuality.ts` |
| Hydrometeorology and reservoir operation | `data/raw/feitsui-hydromet/`, `data/raw/feitsui-operation/` → conversion scripts |
| River water quality | `data/raw/river-water-quality/` → `convertRiverWaterQuality.ts` |
| Pumping stations and sedimentation basins | Local CSV → TWD97-TM2 / EPSG:3826 to WGS84 conversion |
| River ecology and amphibians | Local CSV → TWD97-TM2 / EPSG:3826 to validated WGS84 conversion |
| Storm machinery | Official WGS84 source coordinates are validated before mapping |

Source values are retained where practical. Missing values, `ND`, `<` values, dashes, and malformed text are not silently converted to zero. Map markers are rendered only for validated coordinates.

## Commands

Install dependencies:

```sh
npm install
```

Run tests and TypeScript checking:

```sh
npm test
```

Build for production:

```sh
npm run build
```

Start the development server:

```sh
npm run dev
```

Convert all locally available source data:

```sh
npm run convert:data
```

Selected dataset commands:

```sh
npm run data:fetch:river-ecology
npm run data:convert:river-ecology
npm run data:fetch:amphibian-ecology
npm run data:convert:amphibian-ecology
npm run data:fetch:butterfly-ecology
npm run data:convert:butterfly-ecology
npm run data:fetch:storm-machinery
npm run data:convert:storm-machinery
npm run data:convert:reservoir-sedimentation-surveys
npm run data:convert:preparedness
npm run data:convert:water-expansion
npm run data:verify:water-expansion
```

`npm run fetch:data` performs network I/O and can rewrite raw source files. Use it only when intentionally refreshing source data.

`npm run data:convert:preparedness` is offline and validates stored hashes before rebuilding the decision snapshot. `npm run data:audit:preparedness` explicitly performs network acquisition of the five selected preparedness resources; run it only for an intentional source refresh. Use `npm test` and `npm run build` after conversion.

## Generated static data

The application caches key static assets through `public/sw.js`. Major outputs include:

- `public/data/water-quality-*.json`
- `public/data/river-water-quality-*.json`
- `public/data/river-ecology/{records,summary,sites,metadata}.json`
- `public/data/amphibian-ecology/{records,summary,sites,metadata}.json`
- `public/data/butterfly-ecology/{records,summary,sites,metadata}.json`
- `public/data/storm-rainfall-rented-machinery-sites/{records,metadata,sites}.json`
- `public/data/reservoir-sedimentation-surveys/{records,summary,conversion-report}.json`
- `public/data/preparedness-decision/{snapshot,source-health,review-areas,evidence-summary,conversion-report}.json`

## Deployment

The project builds as a static site. GitHub Pages builds with `GITHUB_PAGES=true`, preserving the `/taipei-feitsui-water-map/` base path.

Inactive analytical panels load on demand. Production builds precache their emitted scripts and styles during PWA installation so previously unvisited panels remain available offline after installation. The default map/chart bundle still carries a documented size warning; see [loading measurements and readiness verification](docs/publication-loading-followup.md).

The footer links to build-generated `THIRD_PARTY_NOTICES.txt`; `runtime-license-inventory.json` records the installed non-development package versions and included license-source hashes. Both files are cached offline. See [closure corrections](docs/closure-fixes.md) for cache ownership, responsive-layout and notice-preservation verification.

## Documentation

- [Customer dashboard insights](doc/customer-dashboard-insights.md)
- [Traditional Chinese README](README.zh-TW.md)
- [Agent and project workflow](AGENTS.md)
- [Preparedness MVP (繁體中文)](docs/preparedness-decision-mvp.zh-TW.md)
- [Preparedness methodology](docs/preparedness-decision-methodology.md)
- [Preparedness official-source audit](docs/preparedness-source-audit.md)

## Contributing data changes

When adding or refreshing a dataset:

1. Preserve raw input under `data/raw/<module>/`.
2. Keep source parsing in a dedicated conversion script.
3. Validate dates, quantities, and coordinates conservatively.
4. Generate static outputs and update PWA cache entries.
5. Add regression coverage for the parser and rerun tests/build.
6. Update both README language versions in the same change.
