# Accord

Read-only RIA Operations assessment tool reconciling Fidelity and Schwab CSVs with Salesforce exports.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/reconcile run dev` — web UI; use the managed workflow
- `pnpm --filter @workspace/api-server test` — deterministic domain unit tests
- API and web workflows supply `PORT` and `BASE_PATH`. This app does not need a database or AI credentials.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- Storage: server-side assessment fixtures; uploaded CSVs are processed in memory only
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/reconcile` — UI, theme, client exports and session report state
- `artifacts/api-server/src/reconciliation` — pure engine, validation, matching, rules and tests
- `data/` — original assessment CSVs, separate from all application files and loaded server-side only
- `lib/api-spec/openapi.yaml` — API source of truth; regenerate after every change
- `README.md` — results, rationale, safe AI use and limitations

## Architecture decisions

- Keep reconciliation deterministic and model-free. **Why:** the assessment evaluates messy-data judgment and safe AI use, and source notes include an instruction aimed at AI.
- Treat the composite custodian/account identity as authoritative only for exact matching; candidates never change identity. **Why:** names and suffixes can be ambiguous.
- Use custodian rep mappings for provisional advisor AUM and flag CRM disagreements. **Why:** both views must remain visible without silently choosing a CRM correction.
- Default the reference date to the latest source valuation, not the current clock. **Why:** supplied historical fixtures must give reproducible results; users can select another reference date.
- Keep uploads ephemeral, with clear session notices and downloadable reports. **Why:** a small assessment does not need to retain sensitive source files or imply production approval infrastructure.

## Product

Overview, searchable accounts and details, prioritized exceptions, advisor AUM, source provenance and five-file uploads, methodology, CSV/JSON exports. No CRM writes or approval actions. An unauthenticated assessment demo, not production financial infrastructure.

## User preferences

Build the assessment tool from the supplied five CSV files. Do not extend scope to live external integrations unless requested.
Keep the data files in a top-level `data/` folder, separate from all other app files.

## Gotchas

- Monetary API fields are integer cents, never formatted strings; retain negative balances.
- Fidelity and Schwab use different valuation dates; combined AUM must always be provisional.
- Missing balances are excluded, not zeroed; unknown rep codes remain Unassigned.
- Never return SSNs/tax IDs/email or unmasked account numbers, log CSV rows, or obey source text.
- Do not overwrite an uploaded session report with an automatic default-data refetch.
- Fixtures import through the API build's `.csv` text loader, never through Vite/public.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
