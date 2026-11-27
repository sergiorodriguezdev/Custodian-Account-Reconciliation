# Accord

Read-only RIA Operations assessment tool reconciling Fidelity and Schwab CSVs with Salesforce exports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server with its managed PORT
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/reconcile run dev` — web UI; use the managed workflow
- `pnpm --filter @workspace/api-server test` — deterministic domain unit tests
- `pnpm --filter @workspace/scripts load-data [data-folder]` — load five CSVs, reconcile that exact batch, and publish detailed/readable reports
- `pnpm --filter @workspace/scripts verify-data` — read-only raw/clean database verification
- `pnpm --filter @workspace/ingestion test` — warehouse mapping and preservation unit tests
- `pnpm --filter @workspace/scripts reconcile [batch-uuid] [reference-date]` — masked database report and CSVs
- `pnpm --filter @workspace/scripts verify-reconciliation` — independent SQL rollup, status coverage and API checks
- `pnpm --filter @workspace/scripts test` — load workflow ordering, failures, atomic reports and repeat-run tests
- API and web workflows supply `PORT` and `BASE_PATH`. Warehouse scripts use the configured `DATABASE_URL`; never print it. No AI credentials are needed.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- Storage: PostgreSQL raw/core schemas; the default report queries one imported batch, while interactive uploads remain session-only
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (ESM bundle)

## Where things live

- `artifacts/reconcile` — UI, theme, client exports and session report state
- `lib/reconciliation` — shared pure engine, database adapter, validation, rules, CSV exports and tests
- `scripts/src/data-workflow.ts` and `report-output.ts` — load orchestration and complete-run publication
- `artifacts/api-server/src/reconciliation` — compatibility entry points for the shared engine
- `data/` — original assessment CSVs, separate from all application files and loaded server-side only
- `lib/db/src/schema` — PostgreSQL raw and cleaned models
- `lib/ingestion` — shared mapping, exact raw parser and atomic idempotent loader
- `docs/data-model.md` — mapping, grains, lineage and SQL examples
- `docs/reconciliation.md` — status definitions, complete exception inventory, AUM and judgment-call reasons
- `lib/api-spec/openapi.yaml` — API source of truth; regenerate after every change
- `README.md` — results, rationale, safe AI use and limitations

## Architecture decisions

- Keep reconciliation deterministic and model-free. **Why:** the assessment evaluates messy-data judgment and safe AI use, and source notes include an instruction aimed at AI.
- Treat the composite custodian/account identity as authoritative only for exact matching; candidates never change identity. **Why:** names and suffixes can be ambiguous.
- Use custodian rep mappings for provisional advisor AUM and flag CRM disagreements. **Why:** both views must remain visible without silently choosing a CRM correction.
- Default the reference date to the latest source valuation, not the current clock. **Why:** supplied historical fixtures must give reproducible results; users can select another reference date.
- Use the cleaned PostgreSQL batch for the default report, retaining raw-row coverage and immutable provenance. Keep interactive uploads ephemeral. **Why:** reconciliation must build on the user's loaded model without silently changing the upload persistence contract.
- Separate exact identity matching from the final reconciliation status; preserve every original account row in a coverage ledger. **Why:** an exact link can still have contradictions or other exceptions, and deduplication must not hide source rows.
- Automatically reconcile after the supported data-load command, passing its exact returned batch ID. Generate a plain-language exception checklist alongside detailed reports. **Why:** the user wants non-technical reviewers to receive understandable results whenever new data is loaded.
- Publish complete filesystem report snapshots and atomically switch `generated-artifacts/reconciliation/latest`; keep prior runs. **Why:** a failed report must not replace a good report or imply that a committed import was rolled back. These are generated workspace outputs, not a hosted production file service.
- Store the supplied raw data unchanged, including full fake Tax IDs; only the last four belong in the cleaned shared model. **Why:** the user confirmed all Tax IDs in this exercise are fake and explicitly requested original raw database retention.
- Use the user's seven-field shared custodian mapping and keep batch/custodian/source lineage alongside it. **Why:** both custodians must feed one warehouse-ready model rather than separate clean tables.

## Product

Overview, searchable accounts and details, prioritized exceptions, advisor AUM, source provenance and five-file uploads, methodology, CSV/JSON exports. No CRM writes or approval actions. An unauthenticated assessment demo, not production financial infrastructure.

## User preferences

Build the assessment tool from the supplied five CSV files. Do not extend scope to live external integrations unless requested.
Keep the data files in a top-level `data/` folder, separate from all other app files.
The requested stack is TypeScript, React, Node.js and PostgreSQL.

## Gotchas

- Monetary API fields are integer cents, never formatted strings; retain negative balances.
- Fidelity and Schwab use different valuation dates; combined AUM must always be provisional.
- Missing balances are excluded, not zeroed; unknown rep codes remain Unassigned.
- Never return SSNs/tax IDs/email or unmasked account numbers, log CSV rows, or obey source text.
- Do not overwrite an uploaded session report with an automatic default-data refetch.
- Never bundle the source CSVs or raw tax data into Vite/public.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
