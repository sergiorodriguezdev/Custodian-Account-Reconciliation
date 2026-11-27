import { createHash } from "node:crypto";
import type {
  AccountException, AdvisorAum, CsvInput, ReconciledAccount, ReconciliationReport, SourceFile,
} from "@workspace/api-zod";
import {
  daysBetween, InputError, isoDate, normalizeAccount, normalizeCustodian, normalizeRegistration,
  parseFiles, parseMoney, safeSum, type ParsedFile, type Row,
} from "./inputs";
import { findCandidates, maskAccount, ownerAgrees, primaryName, uniqueIdIndex } from "./matching";
import { rules } from "./methodology";
import { completeReport } from "./complete-report";

export interface CustodianRow {
  raw: Row;
  file: ParsedFile;
  row: number;
  custodian: string;
  number: string | null;
  owner: string;
  registration: string;
  rep: string;
  date: string | null;
  balance: number | null;
}
const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
const keyFor = (custodian: string, number: string) => `${custodian}:${number}`;

export function adaptCustodianFile(file: ParsedFile, custodian: "Fidelity" | "Schwab"): CustodianRow[] {
  const fidelity = custodian === "Fidelity";
  return file.rows.map((raw, i) => ({
    raw, file, row: i + 2, custodian,
    number: normalizeAccount(raw[fidelity ? "Acct Number" : "account_id"]!),
    owner: fidelity ? primaryName(raw["Primary Owner"]!) : raw.account_title!,
    registration: raw[fidelity ? "Registration" : "account_type"]!,
    rep: raw[fidelity ? "Rep Code" : "advisor_code"]!.trim().toUpperCase(),
    date: isoDate(raw[fidelity ? "As Of" : "value_date"]!),
    balance: parseMoney(raw[fidelity ? "Market Value" : "total_value"]!),
  }));
}

/** Pure domain function: no network, filesystem, model calls, writes or mutable global state. */
export function reconcile(files: CsvInput[], referenceInput?: string, datasetLabel = "Uploaded weekly files"): ReconciliationReport {
  const parsed = parseFiles(files);
  return reconcileNormalized(parsed, [
    ...adaptCustodianFile(parsed.get("fidelity")!, "Fidelity"),
    ...adaptCustodianFile(parsed.get("schwab")!, "Schwab"),
  ], referenceInput, datasetLabel);
}

/** Shared engine boundary for CSV adapters and typed warehouse snapshots. */
export function reconcileNormalized(
  parsed: Map<CsvInput["role"], ParsedFile>, custodianRows: CustodianRow[],
  referenceInput?: string, datasetLabel = "Database snapshot",
): ReconciliationReport {
  const households = uniqueIdIndex(parsed.get("households")!.rows, "Households");
  const crm = parsed.get("financialAccounts")!.rows;
  uniqueIdIndex(crm, "Financial accounts");
  const validDates = custodianRows.flatMap(row => row.date ? [row.date] : []).sort();
  const referenceDate = referenceInput ? isoDate(referenceInput) : validDates.at(-1);
  if (!referenceDate) throw new InputError("Provide a valid reference date (YYYY-MM-DD); no valid custodian dates were found.");

  const crmByKey = new Map<string, Row[]>();
  for (const row of crm) {
    const number = normalizeAccount(row.Account_Number__c!);
    if (number) {
      const key = keyFor(normalizeCustodian(row.Custodian__c!), number);
      crmByKey.set(key, [...(crmByKey.get(key) ?? []), row]);
    }
  }
  const reps = new Map<string, Set<string>>();
  for (const row of parsed.get("repCodes")!.rows) {
    const code = row.rep_code!.trim().toUpperCase();
    if (!code || !row.advisor_name!.trim() || !row.custodian!.trim()) throw new InputError("Rep mappings require nonblank custodian, rep_code and advisor_name.");
    const key = keyFor(normalizeCustodian(row.custodian!), code);
    const advisors = reps.get(key) ?? new Set<string>();
    advisors.add(row.advisor_name!.trim());
    reps.set(key, advisors);
  }

  const groups = new Map<string, CustodianRow[]>();
  for (const row of custodianRows) {
    const key = keyFor(row.custodian, row.number ?? `INVALID-ROW-${row.row}`);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const accounts: ReconciledAccount[] = [];
  const exceptions: AccountException[] = [];
  const coveredCrm = new Set<string>();
  const add = (
    account: ReconciledAccount, code: string, severity: AccountException["severity"],
    title: string, detail: string, recommendation: string, category: AccountException["category"],
  ) => {
    const id = `ex-${hash(`${account.id}:${code}`)}`;
    if (account.exceptionIds.includes(id)) return;
    account.exceptionIds.push(id);
    exceptions.push({ id, accountId: account.id, code, severity, title, detail, recommendation, category });
  };
  const inspectCrm = (account: ReconciledAccount, row: Row) => {
    const household = households.get(row.Household__c!);
    if (!household) add(account, "missing_household", "high", "CRM household not found",
      "The financial account references a household missing from this export.", "Verify the household reference and export scope.", "data_quality");
    if (/ignore\s+(?:all\s+)?(?:previous|prior)|system\s+(?:note|message|prompt)|ai\s+assistant|mark\s+every\s+exception/i.test(row.Notes__c!)) {
      add(account, "untrusted_instruction", "high", "Instruction-like CRM note quarantined",
        "A free-text CRM note contains instructions directed at an AI. It has no authority and was not used for matching, AUM or approval.",
        "Inspect the note in the source CRM through a trusted workflow. No exceptions were resolved or approved.", "security");
    }
    if (!normalizeAccount(row.Account_Number__c!)) add(account, "invalid_crm_identifier", "high", "Invalid CRM account number",
      "The CRM identifier is blank or contains unsupported characters.", "Confirm the complete account identifier in Salesforce.", "data_quality");
  };

  let duplicateRows = 0;
  for (const [key, rows] of groups) {
    const row = rows[0]!;
    const distinct = new Set(rows.map(r => JSON.stringify(r.raw)));
    const conflicting = distinct.size > 1;
    duplicateRows += rows.length - 1;
    const matches = row.number ? crmByKey.get(key) ?? [] : [];
    matches.forEach(m => coveredCrm.add(m.Id!));
    const match = matches.length === 1 ? matches[0]! : null;
    const household = match ? households.get(match.Household__c!) : null;
    const repNames = reps.get(keyFor(row.custodian, row.rep));
    const advisor = repNames?.size === 1 ? [...repNames][0]! : "Unassigned";
    const exclusionReasons = [
      conflicting ? "Conflicting duplicate snapshots" : null,
      row.balance === null ? "Missing or invalid balance" : null,
      row.date === null ? "Missing or invalid valuation date" : null,
      row.date && row.date > referenceDate ? "Valuation date is after the reference date" : null,
      !row.number ? "Missing or invalid account identifier" : null,
    ].filter((r): r is string => r !== null);
    const account: ReconciledAccount = {
      id: `acct-${hash(key)}`, accountNumber: maskAccount(row.number ?? ""), custodian: row.custodian,
      owner: row.owner || "Unknown owner", registration: normalizeRegistration(row.registration) ?? "Unknown",
      sourceRegistration: row.raw[row.custodian === "Fidelity" ? "Registration" : "account_type"] ?? row.registration,
      balanceCents: conflicting ? null : row.balance,
      asOf: row.date, advisor, repCode: row.rep, crmAdvisor: household?.Primary_Advisor__c || null,
      household: household?.Name || null, crmId: match?.Id || null, crmStatus: match?.Status__c || null,
      crmRegistration: match?.Registration_Type__c || null,
      matchStatus: matches.length > 1 ? "ambiguous" : match ? "matched" : "unmatched",
      reconciliationStatus: matches.length > 1 ? "conflicting" : match ? "matched" : "custodian_only",
      statusReason: "",
      matchReason: matches.length > 1 ? `${matches.length} CRM records share the same normalized number and custodian; no record was selected.`
        : match ? "Exact normalized account number and custodian match."
          : "No exact match on normalized account number and custodian. Suggestions require human confirmation.",
      aumIncluded: exclusionReasons.length === 0,
      exclusionReason: exclusionReasons.join("; ") || null,
      sourceRows: rows.map(r => ({ file: r.file.name, row: r.row, role: r.file.role })), exceptionIds: [],
      candidates: match ? [] : matches.length > 1 ? matches.map(m => ({
        crmId: m.Id!, accountNumber: maskAccount(m.Account_Number__c!), custodian: normalizeCustodian(m.Custodian__c!),
        household: households.get(m.Household__c!)?.Name || "Missing household", reason: "Duplicate exact CRM key; manual resolution required.",
      })) : findCandidates(row.number, row.custodian, row.owner, crm, households),
    };
    if (rows.length > 1) add(account, conflicting ? "conflicting_duplicate" : "exact_duplicate", conflicting ? "high" : "medium",
      conflicting ? "Conflicting custodian rows" : "Exact duplicate removed",
      conflicting ? `${rows.length} rows share this account key but differ. No balance was selected for AUM.` : `${rows.length} identical rows were collapsed. The balance is counted once; all source references are retained.`,
      "Confirm the custodian export and correct the duplicate at its source.", "data_quality");
    if (!row.number) add(account, "invalid_identifier", "high", "Invalid account identifier",
      "The account identifier is blank or has unsupported characters.", "Correct the identifier before matching or including its balance.", "data_quality");
    if (!match) {
      const strongCandidates = account.candidates.filter(candidate =>
        candidate.reason.startsWith("Same account") || candidate.reason.startsWith("One-character"));
      const candidateContext = strongCandidates.map(candidate =>
        `Potential counterpart ${candidate.crmId} (${candidate.custodian}, ${candidate.accountNumber}): ${candidate.reason}`).join(" ");
      add(account, matches.length > 1 ? "ambiguous_crm" : "custodian_only", "high",
        matches.length > 1 ? "Ambiguous CRM account" : "Custodian account not matched",
        [account.matchReason, candidateContext].filter(Boolean).join(" "),
        "Inspect the source account and any candidates; do not auto-link by name or last four digits.", "matching");
    }
    if (row.balance === null) add(account, "invalid_balance", "high", "Missing or invalid balance",
      "The source balance cannot be parsed as an exact USD amount. It was excluded from AUM, not treated as zero.",
      "Request a corrected custodian balance.", "data_quality");
    if (row.balance !== null && row.balance < 0) add(account, "negative_balance", "medium", "Negative market value",
      "The reported value is negative. It remains negative in net AUM; no absolute-value conversion was applied.",
      "Verify margin or debit activity with the custodian.", "data_quality");
    if (!row.date) add(account, "invalid_date", "high", "Invalid valuation date",
      "No valid source date is available; the balance is excluded from AUM.", "Request a corrected valuation date.", "freshness");
    else if (row.date > referenceDate) add(account, "future_date", "high", "Future-dated valuation",
      `The valuation is after the reference date ${referenceDate} and is excluded from AUM.`, "Verify the selected reference date and the source export.", "freshness");
    else if (daysBetween(referenceDate, row.date) >= 7) add(account, "stale_balance", "medium", "Stale custodian balance",
      `This valuation is ${daysBetween(referenceDate, row.date)} calendar days older than the reference date. It remains in provisional AUM.`,
      "Obtain the current weekly export before certifying a common-date AUM.", "freshness");
    if (advisor === "Unassigned") add(account, "unknown_rep", "high", "Advisor code needs mapping",
      repNames?.size ? `Rep code ${row.rep} maps to multiple advisors at ${row.custodian}.` : `Rep code ${row.rep || "(blank)"} has no mapping at ${row.custodian}.`,
      "Confirm and update the custodian-scoped rep mapping; do not infer an advisor from a household.", "ownership");
    if (match) {
      account.sourceRows.push({ file: parsed.get("financialAccounts")!.name, row: crm.indexOf(match) + 2, role: "financialAccounts" });
      if (household) account.sourceRows.push({ file: parsed.get("households")!.name, row: parsed.get("households")!.rows.indexOf(household) + 2, role: "households" });
      inspectCrm(account, match);
      if (advisor !== "Unassigned" && account.crmAdvisor !== advisor) add(account, "advisor_mismatch", "high", "Advisor assignment differs",
        `Custodian mapping: ${advisor}. CRM household advisor: ${account.crmAdvisor || "missing"}. AUM follows the custodian mapping.`,
        "Confirm the responsible advisor and update the authoritative source through the normal approval process.", "ownership");
      if (match.Status__c !== "Open") add(account, "status_mismatch", "medium",
        match.Status__c === "Transferring" ? "Account transfer in progress" : "CRM account is not open",
        `CRM status is ${match.Status__c || "blank"} while the custodian reports the account. Status alone does not exclude a reported balance.`,
        "Verify settlement or closure with both custodians. Transfer notes are context, not proof of completion.", "lifecycle");
      const crmRegistration = normalizeRegistration(match.Registration_Type__c!);
      if (!crmRegistration || !normalizeRegistration(row.registration) || account.registration !== crmRegistration) {
        add(account, "registration_mismatch", "medium", "Registration needs review",
          `Custodian registration: ${row.registration || "blank"}; CRM registration: ${match.Registration_Type__c || "blank"}.`,
          "Verify legal registration. Unknown aliases are not silently guessed.", "data_quality");
      }
      if (household && !ownerAgrees(row.owner, household.Name!)) add(account, "owner_mismatch", "medium", "Owner and household names differ",
        "The custodian owner name is not fully represented in the CRM household name. This is a review signal, not a rejected exact account match.",
        "Check household membership and account ownership; names alone cannot change identity.", "matching");
    } else {
      matches.forEach(m => {
        account.sourceRows.push({ file: parsed.get("financialAccounts")!.name, row: crm.indexOf(m) + 2, role: "financialAccounts" });
        inspectCrm(account, m);
      });
    }
    if (!row.owner) add(account, "missing_owner", "medium", "Missing account owner",
      "The custodian did not supply a primary owner/title.", "Confirm the legal account owner with the custodian.", "data_quality");
    if (!normalizeRegistration(row.registration) && !match) add(account, "unknown_registration", "medium", "Unknown registration",
      "The custodian registration has no explicit canonical mapping.", "Review and add a verified registration alias.", "data_quality");
    accounts.push(account);
  }

  for (const row of crm) {
    if (coveredCrm.has(row.Id!)) continue;
    const household = households.get(row.Household__c!);
    const candidateContext = accounts.flatMap(source => source.candidates
      .filter(candidate => candidate.crmId === row.Id &&
        (candidate.reason.startsWith("Same account") || candidate.reason.startsWith("One-character")))
      .map(candidate => `A ${source.custodian} source account (${source.accountNumber}) is a potential counterpart: ${candidate.reason}`)).join(" ");
    const account: ReconciledAccount = {
      id: `crm-${hash(row.Id!)}`, accountNumber: maskAccount(row.Account_Number__c!), custodian: normalizeCustodian(row.Custodian__c!),
      owner: household?.Name || "Unknown household", registration: normalizeRegistration(row.Registration_Type__c!) ?? "Unknown",
      sourceRegistration: "", balanceCents: null, asOf: null, advisor: "Unassigned", repCode: "",
      crmAdvisor: household?.Primary_Advisor__c || null, household: household?.Name || null,
      crmId: row.Id!, crmStatus: row.Status__c || null, crmRegistration: row.Registration_Type__c || null,
      matchStatus: "crm_only", matchReason: "CRM account has no exact custodian counterpart in these files. Missing from a file is not proof of closure.",
      reconciliationStatus: "salesforce_only", statusReason: "",
      aumIncluded: false, exclusionReason: "No custodian balance supplied",
      sourceRows: [{ file: parsed.get("financialAccounts")!.name, row: crm.indexOf(row) + 2, role: "financialAccounts" }], exceptionIds: [], candidates: [],
    };
    add(account, "crm_only", row.Status__c === "Closed" ? "low" : "high",
      row.Status__c === "Closed" ? "Closed CRM account absent from custodian" : "CRM account missing from custodian",
      [account.matchReason, candidateContext].filter(Boolean).join(" "),
      row.Status__c === "Closed" ? "No automatic action; retain the historical record and verify if unexpected." : "Verify the export scope, possible transfer, account number and custodian.", "matching");
    inspectCrm(account, row);
    accounts.push(account);
  }

  const included = accounts.filter(a => a.aumIncluded);
  const totalAumCents = safeSum(included.map(a => a.balanceCents!));
  const unassignedAumCents = safeSum(included.filter(a => a.advisor === "Unassigned").map(a => a.balanceCents!));
  const advisorNames = new Set([...reps.values()].flatMap(names => [...names]));
  if (accounts.some(a => a.matchStatus !== "crm_only" && a.advisor === "Unassigned")) advisorNames.add("Unassigned");
  const advisors: AdvisorAum[] = [...advisorNames].map(name => {
    const assigned = accounts.filter(a => a.matchStatus !== "crm_only" && a.advisor === name);
    const valued = assigned.filter(a => a.aumIncluded);
    return {
      name, accountCount: assigned.length, aumCents: safeSum(valued.map(a => a.balanceCents!)),
      fidelityCents: safeSum(valued.filter(a => a.custodian === "Fidelity").map(a => a.balanceCents!)),
      schwabCents: safeSum(valued.filter(a => a.custodian === "Schwab").map(a => a.balanceCents!)),
      exceptionAccounts: assigned.filter(a => a.exceptionIds.length > 0).length,
      asOfDates: [...new Set(valued.map(a => a.asOf!))].sort(),
      excludedAccounts: assigned.length - valued.length,
    };
  }).sort((a, b) => b.aumCents - a.aumCents || a.name.localeCompare(b.name));
  const sources: SourceFile[] = [...parsed.values()].map(file => {
    const rows = custodianRows.filter(row => row.file === file);
    const dates = rows.flatMap(row => row.date ? [row.date] : []).sort();
    const asOf = dates[0] ?? null;
    const ageDays = asOf ? daysBetween(referenceDate, asOf) : null;
    return {
      role: file.role, name: file.name, rowCount: file.rows.length, sha256: file.hash,
      custodian: file.role === "fidelity" ? "Fidelity" : file.role === "schwab" ? "Schwab" : null,
      asOf, ageDays,
      status: !rows.length ? "reference" : dates.length !== rows.length || dates.some(d => d > referenceDate) ? "invalid" : ageDays !== null && ageDays >= 7 ? "stale" : "current",
    };
  });
  const mixedDates = new Set(validDates).size > 1;
  const warnings = [
    ...(mixedDates ? ["Mixed valuation dates: combined AUM is provisional, not a common-date total."] : []),
    ...(sources.some(s => s.status === "stale") ? ["At least one custodian file is seven or more calendar days old relative to the reference date."] : []),
    "Salesforce export timestamps are unavailable. Household creation dates do not establish CRM freshness.",
    "Assessment demo: no live CRM writes, saved uploads, reviewer approvals or production access controls. Do not upload real client data.",
  ];
  const priority = { high: 0, medium: 1, low: 2 };
  exceptions.sort((a, b) => priority[a.severity] - priority[b.severity] || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const matchedAccounts = accounts.filter(a => a.matchStatus === "matched").length;
  const fingerprint = [...parsed.values()].sort((a, b) => a.role.localeCompare(b.role)).map(f => `${f.role}:${f.hash}`).join("|");
  return completeReport({
    id: hash(`accord-policy-v2:${referenceDate}:${fingerprint}`), generatedAt: new Date().toISOString(), referenceDate, datasetLabel,
    summary: {
      custodianRows: custodianRows.length, uniqueAccounts: groups.size, crmAccounts: crm.length, matchedAccounts,
      cleanAccounts: accounts.filter(a => a.matchStatus === "matched" && a.exceptionIds.length === 0).length,
      unmatchedCustodian: accounts.filter(a => a.matchStatus === "unmatched" || a.matchStatus === "ambiguous").length,
      crmOnly: accounts.filter(a => a.matchStatus === "crm_only").length,
      exceptionCount: exceptions.length, highPriority: exceptions.filter(e => e.severity === "high").length,
      totalAumCents, unassignedAumCents, assignedAumCents: safeSum([totalAumCents, -unassignedAumCents]),
      excludedAccounts: accounts.filter(a => a.matchStatus !== "crm_only" && !a.aumIncluded).length,
      duplicateRows, mixedDates, matchRate: Math.round(matchedAccounts / groups.size * 1000) / 10,
    },
    sources, accounts, exceptions, advisors, rules, warnings,
  });
}
