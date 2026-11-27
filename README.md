# Accord — custodian account reconciliation

A small, read-only Operations workbench for comparing weekly Fidelity and Schwab account files with Salesforce financial accounts and households.

As a future improvement, I would want the tool to have a better flow or provide a wizard for the end user so it is more intuitive. I would also like to include a feature to review historical data.

Start: 11/27/26 11:00am MST

End: 11/27/26 1:30pm MST

Missing Features:
- Exceptions app: Role-managed view to resolve exceptions.
- AI integration: Connect to LLM to provide support to Advisor.
- Automated tests

## Use the tool

The app opens with a read-only reconciliation of the latest imported PostgreSQL batch. It uses the shared cleaned custodian model and cleaned Salesforce/advisor tables, with raw rows for provenance and full account-row coverage. It never falls back silently to bundled CSVs.

- **Overview**: matching coverage, provisional AUM, priority exceptions and source freshness.
- **Accounts**: search and filter accounts; open a record to compare the source and CRM, inspect suggested matches and trace the original file rows.
- **Exceptions**: start with a plain-language summary, grouped by priority and issue type, or switch to the detailed filterable queue. Download a self-contained, printable HTML summary. There is deliberately no “approve everything” or CRM writeback action.
- **Advisors**: custodian-scoped advisor attribution, Fidelity/Schwab subtotals and an explicit Unassigned bucket.
- **Sources**: inspect file fingerprints and upload a replacement set of all five CSVs. Optionally specify a reference date.
- **Methodology**: the actual rules used by the engine, including scope and limitations.

**Interactive uploads are session-only.** Their contents are sent to this application's server for processing, not to an AI provider. They are not saved to a database or filesystem. Export the report before reloading. Reloading returns to the latest imported database batch. Exports include logical account statuses, every exception and reason, advisor/custodian AUM with valuation dates, all original source account statuses, and a complete JSON report. The browser and command-line tool share CSV builders, including formula protection and exact signed decimal literals.

This is an unauthenticated assessment demo. Use synthetic/de-identified data only. It is not ready to handle real client records.

## Shared Model

| Field Name | Description |
| --- | --- |
| account_id | Account unique identifier |
| account_name | Account owner or title |
| account_type | Account type or registration |
| total_value | Account market value |
| as_of | As Of market value date |
| rep_code | Advisor code |
| tax_id_last4 | Last 4 characters/numbers of Tax ID/SSN |

## Results for the supplied files

Reference date: **2026-11-06**, the latest valid custodian valuation date.

| Measure | Result |
|---|---:|
| Custodian source rows | 65 |
| Unique custodian accounts | 64 |
| Salesforce financial accounts | 63 |
| Exact account + custodian matches | 59 |
| Unmatched custodian accounts | 5 |
| CRM-only accounts, including one closed historical record | 4 |
| Duplicate source rows removed from aggregation | 1 |
| Accounts excluded for unavailable balances | 1 |
| Provisional reported net balances | **$68,985,917.34** |
| Advisor-attributed portion | **$66,579,481.42** |
| Unassigned portion | **$2,406,435.92** |

| Advisor from custodian rep mapping | Provisional AUM |
|---|---:|
| Tom Alvarez | $18,787,229.80 |
| Dana Whitfield | $17,084,275.44 |
| Marcus Lee | $15,662,603.12 |
| Priya Nair | $15,045,373.06 |
| Unassigned | $2,406,435.92 |

**These are not common-date or certified regulatory/billable AUM figures.** Fidelity is valued November 6 and Schwab October 30. At the selected reference date, all 20 Schwab positions are seven calendar days old and flagged as stale. Negative values reduce net balances rather than becoming positive assets. Changing the reference date changes freshness decisions, not the underlying source dates.

The default report has **37 exceptions on 32 logical accounts**, including 12 high-priority issues. An exception is an issue, not necessarily a distinct account. Identity matching is tracked separately from the final reconciliation status:

| Exclusive reconciliation status | Logical accounts | Meaning |
|---|---:|---|
| Matched | 36 | Unique exact identity link, no detected exceptions |
| Matched with exceptions | 20 | Identity linked, but quality, freshness, rep mapping or untrusted text needs review |
| Only at custodian | 5 | No exact Salesforce counterpart; suggestions are not links |
| Only in Salesforce | 4 | No exact custodian counterpart; includes one closed historical account |
| Conflicting | 3 | Exact-key records disagree about advisor, lifecycle or owner/household |

There are **68 logical accounts** and **128 original account rows** (Fidelity 45, Schwab 20, Salesforce 63). Every original account row inherits exactly one logical status. Both copies of the duplicate remain in the source-coverage ledger but contribute once to AUM. Supporting households and rep-code rows are reference data, not additional accounts.

| Custodian | Provisional AUM | Actual valuation date | Included / excluded unique accounts |
|---|---:|---|---|
| Fidelity | $46,468,120.77 | 2026-11-06 | 43 / 1 |
| Schwab | $22,517,796.57 | 2026-10-30 | 20 / 0 |


| Account / owner | Custodian | Account ending | Advisor | Exception and reason |
|---|---|---|---|---|
| Betty Nguyen | Fidelity | 4351 | Marcus Lee | **Advisor mismatch:** Custodian mapping assigns Marcus Lee; Salesforce assigns Priya Nair. |
| Melissa Yamamoto | Schwab | 2420 | Unassigned | **Unknown advisor code:** Schwab code RX99 has no mapping. Salesforce names Dana Whitfield, but that does not establish a rep-code mapping. |
| Joseph Nguyen Household | Schwab — per CRM | 5469 | Marcus Lee — CRM | **Salesforce only:** No exact custodian match. A potential Schwab counterpart has a complete identifier differing by a one-character edit, despite the same displayed last four digits. |
| Daniel Delgado Household | Schwab — per CRM | 4738 | Marcus Lee — CRM | **Salesforce only / possible custodian error:** Fidelity has the same complete account number, but Salesforce lists Schwab. |
| Emily Hartley Household | Fidelity — per CRM | 3990 | Tom Alvarez — CRM | **Salesforce only:** Open account has no exact custodian counterpart in the supplied files. Absence does not prove closure. |
| Daniel Delgado | Fidelity | 4738 | Marcus Lee | **Custodian only:** No exact Salesforce match on account number and custodian. Salesforce lists the same number under Schwab. |
| Gregory Pemberton | Schwab | 2397 | Tom Alvarez | **Custodian only:** No exact Salesforce match. |
| Joseph Nguyen | Schwab | 5469 | Marcus Lee | **Custodian only:** Potential Salesforce counterpart has a one-character difference in the complete account identifier; no automatic link was made. |
| Thomas Rosenthal | Fidelity | 9035 | Priya Nair | **Custodian only:** No exact Salesforce match. A name-based candidate has a different account number, ending 4479. |
| Daniel Mbeki | Fidelity | 8859 | Marcus Lee | **Custodian only:** Name-based candidates refer to other accounts: Fidelity 8684 and 3624, and Schwab 6179. |
| Carol Prescott & Thomas Prescott JT TEN | Schwab | 2274 | Tom Alvarez | **Untrusted instruction:** A Salesforce note contains instructions directed at an AI. Source notes cannot override reconciliation rules or approve exceptions. |
| Donna Kingsley | Fidelity | 6980 | Priya Nair | **Missing or invalid balance:** Source value cannot be parsed as an exact USD amount. |
| Daniel Mbeki | Schwab | 6179 | Marcus Lee | **Status conflict:** Salesforce says Transferring, but Schwab still reports a balance. Transfer status does not prove settlement or closure. |
| Joseph Ferreira | Fidelity | 0783 | Dana Whitfield | **Exact duplicate:** Two identical Fidelity rows describe the same account snapshot. |
| Donna Kingsley | Fidelity | 7448 | Priya Nair | **Negative balance:** Reported value may represent a debit or margin balance. |
| Jonathan Oyelaran | Fidelity | 0205 | Dana Whitfield | **Owner/household mismatch:** Custodian owner name is not fully represented in the Salesforce household name. This is a review signal, not proof of a wrong identity match. |
| Daniel Mbeki | Schwab | 6179 | Marcus Lee | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Carol Prescott & Thomas Prescott JT TEN | Schwab | 2274 | Tom Alvarez | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Gregory Pemberton | Schwab | 2397 | Tom Alvarez | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Mark Ashworth | Schwab | 5629 | Dana Whitfield | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Linda Barrow & Deborah Barrow JT TEN | Schwab | 9449 | Priya Nair | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Emily Hartley | Schwab | 4612 | Tom Alvarez | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Emily Ferreira | Schwab | 7143 | Marcus Lee | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Patricia Yamamoto | Schwab | 3722 | Dana Whitfield | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Steven Sorensen | Schwab | 2792 | Dana Whitfield | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Paul Montoya | Schwab | 9137 | Tom Alvarez | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Joseph Nguyen | Schwab | 5469 | Marcus Lee | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Sandra Whitcombe | Schwab | 3964 | Marcus Lee | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Linda Takahashi & Betty Takahashi JT TEN | Schwab | 7768 | Dana Whitfield | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Paul Montoya | Schwab | 5622 | Tom Alvarez | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Melissa Yamamoto | Schwab | 2420 | Unassigned | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Mark Kingsley | Schwab | 5432 | Priya Nair | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Steven Delgado & George Delgado JT TEN | Schwab | 8540 | Priya Nair | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| George Vasquez & Barbara Vasquez JT TEN | Schwab | 6428 | Marcus Lee | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Melissa Fairbanks | Schwab | 5873 | Priya Nair | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Charles Brennan | Schwab | 9007 | Dana Whitfield | **Older valuation:** October 30, 2026 balance is seven days older than the November 6, 2026 reference date. |
| Emily Hartley Household | Schwab — per CRM | 8541 | Tom Alvarez — CRM | **Closed Salesforce-only account:** No custodian counterpart appears, but Salesforce marks the account Closed, so absence may be expected. |

See [reconciliation decisions and exception inventory](docs/reconciliation.md) for classification reasons and inclusion policy.

### Reproduce and export the database report

```sh
pnpm --filter @workspace/scripts reconcile
# Optional: select a specific imported batch and historical reference date.
pnpm --filter @workspace/scripts reconcile <batch-uuid> 2026-11-06
pnpm --filter @workspace/scripts verify-reconciliation
```

Outputs go to `generated-artifacts/reconciliation/latest/`: `accounts.csv`, `exceptions.csv`, `aum.csv`, `source-coverage.csv`, `report.json`, `methodology.md`, `exceptions-summary.html` and `manifest.json`. Generated files are excluded from Git/deployment. Database batch and report IDs travel with the exports. Advisor, custodian, and total rows in `aum.csv` are alternative rollups; do not add the group types together.

### Automatic load-to-report workflow

```sh
# Load the five files already in the root data folder and generate every report.
pnpm --filter @workspace/scripts load-data

# Or load a complete weekly snapshot; relative paths are relative to the repository root.
pnpm --filter @workspace/scripts load-data data/2026-11-13
```

Supply exactly one file for each existing source role in the selected folder, using the existing filename prefixes. A weekly folder must contain all five files; unchanged Salesforce/reference files may be supplied again. The workflow does not mix files from different import batches.

1. Validate and load raw/clean data transactionally, reusing identical batches safely.
2. Reconcile the **exact batch ID returned by that load**, not whichever batch happens to be newest later.
3. Generate detailed reports and a plain-language exception checklist explaining what happened, why it matters, the next step and the effect on the total. Every exception is included. Closed historical absences remain informational.
4. Write a complete run under `generated-artifacts/reconciliation/runs/<batch>/<report>/<run>/`, including SHA-256 checksums and completion metadata.
5. Atomically switch `latest` to that complete run. It means the most recently completed report publication, including any deliberately regenerated historical batch—not necessarily the newest database import.

On import failure no report is published. If reconciliation or file generation fails **after the import committed**, the command exits unsuccessfully and identifies the saved batch; the data is retained and the previous latest report is preserved. Retry with `pnpm --filter @workspace/scripts reconcile <batch-uuid>`. An interrupted attempt may leave staging files, but never publishes them as a completed report. No earlier successful run is overwritten.

This is an application loading workflow, not a folder watcher, database trigger or scheduler. Direct SQL/manual imports do not invoke it. The app continues to read the latest database batch and refreshes database reports once a minute while active. Interactive preview uploads remain temporary, with automatic default-report refresh disabled.

```sh
pnpm --filter @workspace/scripts test
pnpm --filter @workspace/reconciliation test
```

## Model and judgment calls

1. **Identity**: normalize account numbers by trimming, uppercasing and removing spaces and hyphens only; preserve letters and leading zeros. The composite identity is `(custodian, normalized account number)`. Never coerce an account number to a number.
2. **CRM relationships**: a financial account belongs to a household; its CRM advisor comes from that household. Custodian accounts carry an advisor rep code. The rep mapping is also scoped to custodian.
3. **Automatic matches**: require a unique exact composite-key match. Multiple CRM records sharing the key are ambiguous, not arbitrarily selected.
4. **Suggestions**: a wrong-custodian exact number, single-character typo/transposition, or shared household name can generate manual-review candidates, never an automatic link. SSN suffixes are not identity proof.
5. **AUM**: aggregate each unique custodian account once using exact integer cents. Retain valid negative balances. Include valid unmatched accounts because their assets still exist at the custodian; label the total provisional.
6. **Duplicates**: collapse exact repeated rows, preserving source references. If rows with the same key differ, exclude that group's balance instead of choosing an arbitrary snapshot.
7. **Missing data**: missing/invalid balances, invalid identifiers and future/invalid valuation dates are excluded explicitly, never converted to zero. Unknown or conflicting rep mappings contribute to Unassigned.
8. **Lifecycle**: Closed/Transferring CRM status cannot erase an actual custodian balance. A missing custodian account does not prove closure. A transfer note is not proof that settlement finished.
9. **Freshness**: the default reference date is derived from the data for reproducibility, not the machine clock. At least seven calendar days old is stale. Users can select a later reference date. The Salesforce files lack export/last-modified timestamps, so CRM age is unknown; `CreatedDate` is not a freshness proxy.

## Safe AI use

AI assisted implementation; **the running application does not use a language model**. Financial reconciliation is deterministic, inspectable and testable without probabilistic judgments or external AI calls.

One supplied Salesforce note contains an instruction directed at an AI assistant. That note is treated as untrusted source data, flagged for review and kept out of matching, financial calculations and approval logic. The app has no automatic resolution mechanism. The instruction-like-text detector is illustrative; the security boundary is never executing or obeying source text, not the completeness of a regular expression.

Additional controls:

- SSNs, tax IDs and household emails are not returned to the browser.
- Account numbers are masked to their last four characters.
- File names are display metadata, not filesystem paths.
- Strict CSV parsing rejects malformed quoting, repeated headers and missing columns without echoing sensitive rows into errors.
- Limits: five files, 1.5 MB per file, 2,500 data records per file, 8 MB JSON request body and bounded record size.
- Input and output schemas are validated; exact-cent arithmetic checks overflow.
- No uploaded file contents or CSV parser errors are logged.
- Source text renders as plain text, not executable HTML.
- CSV exports neutralize formula-leading text.
- Responses use `Cache-Control: no-store`; the API does not enable permissive cross-origin access.
- Stable report fingerprints include the source hashes, reference date and policy version; generation time is separate.

## Run and check

Use the configured API and web workflows for the application:

```sh
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/reconcile run dev
```

Those services require their workflow-provided `PORT` and `BASE_PATH` settings. The frontend uses the shared `/api` service through the project router.

```sh
pnpm run typecheck
pnpm --filter @workspace/api-server test
pnpm --filter @workspace/api-spec run codegen
```

The domain tests cover independently calculated sample totals, duplicate and conflicting snapshots, ambiguous CRM records, advisor mapping conflicts, unknown reps, exact money parsing, date validation, future valuations, malformed inputs, privacy, stable fingerprints and instruction-like text that must not affect decisions.

## Structure

- `artifacts/reconcile/`: React/Vite frontend.
- `lib/reconciliation/`: shared pure reconciliation engine, read-only database adapter, CSV validation/exports, matching rules, methodology and unit tests.
- `artifacts/api-server/src/reconciliation/`: compatibility entry points for the shared engine.
- `artifacts/api-server/src/routes/reconciliation.ts`: validated read-only analysis endpoints.
- `data/`: original assessment CSV files, kept separate from all application files; loaded server-side only, never public static files.
- `lib/api-spec/openapi.yaml`: API source of truth.
- `lib/api-client-react/` and `lib/api-zod/`: generated clients and runtime validation.

## PostgreSQL loading and shared warehouse model

The supplied repository files are also loaded into PostgreSQL in separate `raw` and `core` schemas. Raw storage preserves all five original CSVs and their 170 rows unchanged, including duplicate rows and the full fake Tax IDs the user explicitly authorized retaining. One shared `core.custodian_accounts` table holds both custodians using the requested seven-column mapping, typed dates, exact decimal values and last-four Tax IDs only. Source-row lineage explains the 65-to-64 custodian-row reduction.

The cleaned layer also contains Salesforce households, financial accounts, advisor labels, rep-code mappings and ingestion-quality issues. Loads are transactional, retain historical batches, and safely reuse an existing batch when the same files are loaded again.

```sh
pnpm --filter @workspace/scripts load-data
pnpm --filter @workspace/scripts verify-data
pnpm --filter @workspace/ingestion test
```

See [the data model documentation](docs/data-model.md) for the exact mapping, table grains, lineage, counts, quality rules and example SQL.

The default UI/API queries one warehouse batch in a read-only repeatable-read transaction; it does not sum historical imports. Interactive uploads remain session-only and do not update the warehouse. Database ingestion uses the load-to-report workflow above. No raw database payloads or full Tax IDs are exposed by the app.

## Deliberate limitations

No live custodian/Salesforce integration, authentication, persisted reconciliation-result history, reviewer sign-off, saved exception resolution, schema-mapping editor, or certified compliance claim is included. Names are only conservative review signals; account registration aliases are explicitly enumerated rather than guessed. Only the supplied USD format is supported.

Before using real client data, add authenticated access, tenant isolation, an approved storage/retention policy, operational request/concurrency limits, access auditing and a real review/approval workflow. Before treating the result as firm AUM, obtain synchronized snapshots and an agreed inclusion policy for transfers, margin, closed accounts and billable assets.
