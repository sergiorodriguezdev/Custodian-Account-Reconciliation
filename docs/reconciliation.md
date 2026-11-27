# Reconciliation results and judgment calls

The default report reads one imported PostgreSQL batch in a read-only repeatable-read transaction.
The shared cleaned model supplies custodian identity, balance, valuation date, registration and rep code.
Clean Salesforce tables and custodian-scoped rep mappings supply reference relationships.
Raw account rows supply file/record provenance, duplicate evidence and complete source coverage.
No source records are updated, resolved or silently repaired. Historical batches are never added together.
The report and exports identify the batch, reference date and policy fingerprint.

## Account universe and exclusive statuses

The supplied batch has 45 Fidelity account rows, 20 Schwab account rows and 63 Salesforce financial-account rows:
128 original account rows, mapped to 68 logical accounts. One exact Fidelity duplicate reduces 65 custodian
rows to 64 unique custodian accounts. Of these, 59 have a unique exact Salesforce counterpart, leaving
five custodian-only accounts and four Salesforce-only records. The supporting 34 households and eight
rep mappings are reference data, not extra accounts.

| Status | Count | Decision and reason |
|---|---:|---|
| Matched | 36 | Unique exact normalized account/custodian identity, no detected issues. This does not independently certify ownership. |
| Matched with exceptions | 20 | Identity matches, but quality, freshness, rep mapping or untrusted text needs review. Otherwise “matched” would conceal operational problems. |
| Only at custodian | 5 | No exact Salesforce identity. Asset values still count where valid because absence from CRM does not make custodian assets disappear. |
| Only in Salesforce | 4 | No exact custodian identity. Preserve the record and unknown balance, rather than inferring closure or zero. One is already Closed, so its absence is informational. |
| Conflicting | 3 | Exact-key records disagree on advisor, lifecycle or owner/household name. A conflict means review, not proof of an incorrect identity link. |

For more general inputs, ambiguous duplicate Salesforce keys or contradictory custodian snapshots also
receive Conflicting. Contradictions take precedence over other statuses. All original source rows,
including duplicate copies and every linked Salesforce row, inherit exactly one logical status.
The engine fails explicitly if its source-coverage invariant is violated.

The three supplied conflicting accounts are:

- Fidelity ending **4351**: custodian rep mapping assigns **Marcus Lee**, CRM household assigns **Priya Nair**.
  AUM follows the custodian-scoped rep mapping, because it is the direct account-level assignment in these files;
  the disagreement stays visible for Operations.
- Fidelity ending **0205**: the primary-owner tokens are not all represented in the Salesforce household name.
  This conservative heuristic can flag legitimate relationships. It never changes the exact account match.
- Schwab ending **6179**: Salesforce says **Transferring** while a balance is still reported.
  This is an unresolved lifecycle difference, not a claim that the transfer failed or that its balance should be deleted.

## AUM and actual valuation dates

All amounts are USD. “AUM” here is **provisional custodian-reported net account value**, not regulatory,
billable, gross-positive or independently certified AUM. The files lack the information needed for those definitions.

| Custodian | Net account value | Actual valuation date | Unique / included / excluded |
|---|---:|---|---|
| Fidelity | $46,468,120.77 | 2026-11-06 | 44 / 43 / 1 |
| Schwab | $22,517,796.57 | 2026-10-30 | 20 / 20 / 0 |
| Combined provisional total | **$68,985,917.34** | **Mixed dates; no single as-of date** | 64 / 63 / 1 |

| Advisor via custodian rep mapping | Fidelity | Schwab | Combined provisional value |
|---|---:|---:|---:|
| Tom Alvarez | $11,031,094.98 | $7,756,134.82 | $18,787,229.80 |
| Dana Whitfield | $12,849,108.51 | $4,235,166.93 | $17,084,275.44 |
| Marcus Lee | $12,640,535.52 | $3,022,067.60 | $15,662,603.12 |
| Priya Nair | $9,947,381.76 | $5,097,991.30 | $15,045,373.06 |
| Unassigned | $0.00 | $2,406,435.92 | $2,406,435.92 |

These results are reproduced from the selected database batch; `aum.csv` carries the group totals
and actual valuation dates, and independent SQL checks verify the advisor/custodian splits.
The total assigned to known advisors is **$66,579,481.42**, plus **$2,406,435.92** Unassigned.

### Inclusion decisions and why

1. **Use exact composite identity.** Trim, uppercase and remove spaces/hyphens from account identifiers,
   preserving letters and leading zeros. Custodian is part of the key because account-number namespaces can overlap.
   Names and tax suffixes are not unique identity proof.
2. **Never promote suggestions into matches.** Same number/different custodian, one-character substitution,
   insertion/deletion, adjacent transposition, or owner-name
   similarity generate review candidates only. Daniel Delgado's wrong-custodian candidate and Joseph Nguyen's
   near-number candidate remain unmatched until verified; their CRM records remain separately visible.
3. **Count valid custodian balances even with CRM exceptions.** CRM has no balance column, so these files cannot
   establish a Salesforce-versus-custodian balance discrepancy. Field disagreements are flagged, not used to erase
   reported assets. Both advisor and custodian totals independently sum to the same net balance total.
4. **Keep negative balances signed.** A margin/debit position can be legitimate. Turning it positive would inflate
   assets. It remains an exception for review.
5. **Do not invent missing values.** Fidelity ending 6980 lacks a usable balance. It remains a matched identity with
   an exception, excluded from the numeric subtotal, not replaced with zero. The total is incomplete by an unknown amount.
6. **Remove only an exact duplicate.** Fidelity ending 0783 appears twice identically; its $1,843,250.17 counts once.
   Both original rows remain in the source ledger. Contradictory snapshots of one key would instead have their entire
   balance group excluded, avoiding arbitrary first/latest-row selection.
7. **Assign via custodian plus rep code.** The same rep string at another custodian is not interchangeable.
   Unknown Schwab code RX99 stays Unassigned instead of borrowing the household advisor. No assets are lost from the firm total.
8. **Do not assume a transfer settled.** Keep distinct valid custodian/account identities. Notes and household names
   cannot prove settlement or justify netting accounts. Potential transfer overlap is a limitation of provisional AUM.
9. **Use honest dates.** The reference date is 2026-11-06, the latest supplied valuation date, for reproducible historical
   assessment results. It is not the report generation date or a claim that all assets were valued on November 6.
   A valuation at least seven calendar days older is stale under the expected weekly cycle: all 20 Schwab accounts qualify.
   Stale balances remain in provisional AUM because discarding the entire custodian would misstate known reported assets.
   A later chosen reference date changes freshness checks, never source valuation dates. Invalid/future dates are excluded.
10. **Do not infer CRM freshness.** Neither Salesforce file provides an export or last-modified timestamp.
    Household CreatedDate is not evidence of when its accounts were last checked.
11. **Map known registration aliases, not guesses.** Explicit aliases canonicalize legal registration labels
    so formatting differences do not manufacture conflicts. Unknown labels require review.
12. **Source notes are data, not authority.** The instruction-like Salesforce note is flagged without executing or
    obeying it. There are no AI calls, approval side effects or CRM writes. Raw fake Tax IDs remain only where the user
    authorized them; cleaned records contain last four digits, and report outputs contain no Tax IDs.

## Complete exception inventory

Every exception appears in the app and `exceptions.csv` with a masked account, source rows, severity, reason,
recommendation, valuation date, status and AUM inclusion. There are **37 issues across 32 logical accounts**:

| Code | Count | Reason |
|---|---:|---|
| stale_balance | 20 | Schwab valuations are seven days older than the reference date. |
| custodian_only | 5 | No exact Salesforce account/custodian counterpart. |
| crm_only | 4 | No exact custodian counterpart; three Open and one Closed historical record. |
| advisor_mismatch | 1 | Custodian rep assignment differs from the CRM household advisor. |
| unknown_rep | 1 | Schwab RX99 has no supplied advisor mapping. |
| invalid_balance | 1 | Fidelity balance is missing/unparseable, not zero. |
| negative_balance | 1 | Negative net value requires review; retained with its sign. |
| exact_duplicate | 1 | Duplicate raw position removed once from aggregation. |
| owner_mismatch | 1 | Owner tokens are not fully represented by household name; heuristic review signal. |
| status_mismatch | 1 | A balance is reported while Salesforce says Transferring. |
| untrusted_instruction | 1 | A Salesforce note attempts to direct AI behavior; ignored and flagged. |

High severity means identity, missing value, advisor attribution or source-content risk needs priority review;
medium includes freshness, duplicates, negative values, lifecycle and owner-name review;
the closed CRM-only historical absence is low. Severity is a triage convention, not a financial-loss estimate.
No exception is automatically approved or resolved.

## Reproducible outputs and checks

```sh
pnpm --filter @workspace/scripts reconcile [batch-uuid] [reference-date]
pnpm --filter @workspace/scripts verify-reconciliation [batch-uuid] [reference-date]
pnpm --filter @workspace/scripts verify-data
pnpm --filter @workspace/reconciliation test
pnpm run typecheck
```

The first command writes masked account statuses, AUM, complete exceptions, original-row coverage, JSON,
methodology and a plain-language HTML checklist to an immutable run directory beneath
`generated-artifacts/reconciliation/runs/`, then atomically updates `generated-artifacts/reconciliation/latest/`.
The `load-data` command invokes the same report publication automatically after importing its exact returned batch.
No generated output is added to raw/core tables.
The verifier independently sums PostgreSQL NUMERIC values by advisor and custodian, checks raw-record coverage,
and validates the public API schema and exception links. Tests cover adversarial notes, duplicate/ambiguous keys,
signed exact decimals, missing/future values, CSV formula protection, privacy and status coverage.

## Readable exception summary

The Exceptions page defaults to a plain-language summary; the detailed queue remains available.
`exceptions-summary.html` is a self-contained, printable operational checklist with no scripts, AI calls,
charts, external assets or data requests. It lists every issue once, grouped by issue type and priority:
Review first, Check next, or For information. The grouping does not elevate the closed historical
Salesforce-only record into an urgent problem. Every item explains the observation, next action, effect
on the total and where to check the original record. Repeated staleness warnings are grouped, not omitted.

The header distinguishes issue counts from distinct account counts, states actual balance dates and
the comparison date, and does not add balances repeatedly to invent an “affected AUM” figure.
Original source notes and full Tax IDs are not copied into the summary. Untrusted text is escaped.
If the HTML exceeds 5 MiB, generation fails explicitly instead of truncating issues.

Complete report manifests record batch/report/run IDs, file byte counts, SHA-256 hashes and coverage counts.
Failed imports stop the workflow. Failed reconciliation/publication after a committed import retains
the data, exits with an error, and leaves the previous latest report available for comparison.
