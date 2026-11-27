# PostgreSQL raw and cleaned data model

The assessment's database-loading step preserves unchanged raw inputs and builds one cleaned model for both custodians. The React UI and reconciliation API now read this warehouse model for their default report; interactive replacement-file uploads remain session-only. See [the reconciliation policy and results](reconciliation.md).

## Layers and grain

### `raw` — source preservation

| Table | Grain | Current rows |
|---|---|---:|
| `raw.import_batches` | One complete set of five source files and transformation version | 1 |
| `raw.source_files` | One source role/file within a batch | 5 |
| `raw.records` | One parsed CSV data record, including duplicate records | 170 |

`source_files` retains the original UTF-8 CSV text, original filename, ordered headers, byte length, row count, and SHA-256 hash. File text preserves quoting, currency formatting, empty fields, line endings, and any BOM. Raw rows additionally retain each untrimmed string cell under its original column name, the original record text, source file ID and one-based CSV record number (header is record 1).

The user confirmed that all Tax IDs in the supplied exercise are fake and explicitly requested unchanged raw database storage. Full fake Fidelity Tax IDs therefore remain in the **raw** layer. They are not logged, returned by an API, or copied into the cleaned account model. The original files remain unchanged in the repository's top-level `data/` directory.

Ingestion is append-only: the loader never updates or deletes raw data. This is a loader convention, **not** a database-level write-protection policy; privileged database users can still change rows. Production use would require restricted database roles, retention rules, access audits and other controls.

### `core` — typed, shared models

| Table | Grain | Current rows |
|---|---|---:|
| `core.custodian_accounts` | One account per custodian per import batch | 64 |
| `core.custodian_account_sources` | One raw source row linked to its cleaned account | 65 |
| `core.households` | One Salesforce household ID per batch | 34 |
| `core.financial_accounts` | One Salesforce financial-account ID per batch | 63 |
| `core.rep_codes` | One custodian + rep code per batch | 8 |
| `core.advisors` | One distinct supplied advisor-name label | 4 |
| `core.ingestion_issues` | One detected ingestion issue on a source row/field | 4 |

There is **one** cleaned custodian account table, not a Fidelity table and a Schwab table. The grain includes `batch_id`, allowing later batches to preserve historical snapshots instead of overwriting account history. `as_of` is the source valuation date; `imported_at` is a separate timestamp on the batch. Import time is not substituted for valuation time.

Use `(batch_id, custodian, account_id)` as the account snapshot's natural key and its UUID as a surrogate key. `account_id` alone is not globally unique. SQL foreign keys enforce source lineage within the same batch and Salesforce financial-account-to-household relationships.

## User-provided shared custodian mapping

| Shared column | PostgreSQL type | Schwab source | Fidelity source | Cleaning |
|---|---|---|---|---|
| `account_id` | `text NOT NULL` | `account_id` | `Acct Number` | Trim, uppercase, remove spaces/hyphens; retain letters and leading zeros |
| `account_name` | `text` | `account_title` | `Primary Owner` | Trim only; do not infer a new legal name |
| `account_type` | `text` | `account_type` | `Registration` | Explicit canonical registration aliases |
| `total_value` | `numeric(20,2)` | `total_value` | `Market Value` | Remove `$`/valid thousands separators; validate exact cents; retain negative values |
| `as_of` | `date` | `value_date` | `As Of` | Validate the calendar date and store `yyyy-mm-dd` |
| `rep_code` | `text` | `advisor_code` | `Rep Code` | Trim and uppercase |
| `tax_id_last4` | `varchar(4)` | `ssn_last4` | `Tax ID` | Validate input; store only the last four digits as text, including leading zeros |

The submitted mapping said Schwab `value_data`; the actual CSV column is `value_date`, which is used here.

Additional fields on the shared table are `id`, `batch_id`, `custodian`, `advisor_id` and `quality_status`. No full Tax ID column exists on the cleaned custodian table.

Registration aliases map to `Individual`, `Joint`, `IRA`, `Roth IRA`, `SEP IRA` or `Trust`. Unknown aliases become `NULL` with an issue, not a guess. Original registration strings are available through source lineage.

`total_value` is passed to PostgreSQL as a validated decimal string, never a JavaScript floating-point number. It supports the full declared `numeric(20,2)` range without rounding. Missing values stay `NULL`, not zero.

## Other cleaned entities

- **Households:** preserve the Salesforce ID, trimmed name and email, validated creation date, and advisor reference. Creation date is not a last-modified timestamp.
- **Financial accounts:** preserve the Salesforce ID, link the household within the batch, normalize custodian/account ID/registration, and retain status and notes. Notes remain untrusted text. No note can approve an exception.
- **Rep codes:** map `(batch_id, custodian, rep_code)` to an advisor. The same code at different custodians is not assumed to mean the same thing.
- **Advisors:** names are the only advisor identifiers supplied. This dimension represents distinct supplied labels, not a claim that names are globally unique person identifiers. Unknown codes leave `advisor_id` null; no CRM-based reassignment is invented.

## Duplicates, errors and lineage

The 65 supplied custodian rows contain one exact duplicate. Both original rows remain in raw storage and both link to one cleaned account through `custodian_account_sources`. This produces 64 cleaned account snapshots, not 65.

Conflicting rows sharing the same normalized account key within a batch are kept in raw storage with issues and **quarantined** from the cleaned account table. The loader never selects an arbitrary winner. Blank/invalid account keys are also quarantined.

Rows with valid account identities but invalid individual fields stay in the cleaned model with `NULL` for the invalid field and `quality_status = 'needs_review'`. Original values remain available in raw. Exact duplicate reference rows are represented once in the corresponding cleaned reference model; conflicting reference IDs are quarantined.

For the supplied files, the four ingestion issues are:

- Missing balance: `total_value` remains null.
- Negative balance: the signed decimal is retained.
- Unmapped rep code: `advisor_id` remains null.
- Exact duplicate row: retained in raw and linked without double-counting.

Ingestion issues are not the reconciliation exception queue. Advisor disagreements, stale snapshots, unmatched CRM accounts and lifecycle checks remain separate reconciliation concerns.

## Loading and verification

```sh
# Apply the declared schema to the development database.
pnpm --filter @workspace/db run push

# Atomically load all five repository files.
pnpm --filter @workspace/scripts load-data

# Read-only comparison of database contents against data/.
pnpm --filter @workspace/scripts verify-data

# Unit checks for mappings, raw fidelity, decimals, dates and Tax ID suffixes.
pnpm --filter @workspace/ingestion test
```

The database connection uses the configured `DATABASE_URL`; its value is never printed.

**Schema-tooling caution:** the installed Drizzle Kit can misidentify existing multi-column constraints during a subsequent `push` and offer to truncate populated tables. Do not accept truncation or use force as a workaround. Existing constraints were inspected in PostgreSQL, and the final lineage constraints were applied with targeted, transactional, non-destructive development SQL. Inspect schema-command output rather than trusting the process exit code alone. No stored rows were deleted.

The entire load, including raw data, cleaned entities and quality issues, runs in a single database transaction. Unexpected errors roll back the full batch. Structural CSV errors are rejected before writes. No tables are created at application startup.

A unique fingerprint includes the five role/content hashes and the transformation version. Re-running the same inputs returns the existing batch without adding rows; concurrent identical loads share the same safeguard. A changed input or a new transformation version produces a new historical batch. Because filenames are not part of the fingerprint, renamed copies of identical source content reuse the original batch and its original filenames.

Verification compares every original file's text and hash, every raw cell and record, the cleaned custodian mappings and lineage, the reference-table counts, and the exact net total. It uses a read-only, repeatable-read transaction.

## Example queries

Always select a specific batch (bind `$1` to `batch_id`) to avoid double-counting historical snapshots.

```sql
-- Shared model, including the custodian namespace.
SELECT custodian, account_id, account_name, account_type,
       total_value, as_of, rep_code, tax_id_last4, quality_status
FROM core.custodian_accounts
WHERE batch_id = $1
ORDER BY custodian, account_id;

-- Provisional reported value by advisor and valuation date.
-- This is not a certified common-date AUM calculation.
SELECT a.advisor_name, c.custodian, c.as_of,
       count(*) AS accounts, sum(c.total_value) AS reported_net_value,
       count(*) FILTER (WHERE c.total_value IS NULL) AS unavailable_balances
FROM core.custodian_accounts c
LEFT JOIN core.advisors a ON a.id = c.advisor_id
WHERE c.batch_id = $1
GROUP BY a.advisor_name, c.custodian, c.as_of;

-- Source provenance without selecting Tax IDs.
SELECT c.account_id, f.file_name, r.record_number, f.sha256
FROM core.custodian_accounts c
JOIN core.custodian_account_sources s ON s.custodian_account_id = c.id
JOIN raw.records r ON r.id = s.raw_record_id
JOIN raw.source_files f ON f.id = r.file_id
WHERE c.batch_id = $1
ORDER BY c.account_id, r.record_number;
```
