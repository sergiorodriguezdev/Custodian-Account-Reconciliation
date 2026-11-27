import type { MatchCandidate } from "@workspace/api-zod";
import { InputError, nameTokens, normalizeAccount, normalizeCustodian, type Row } from "./inputs";

export function uniqueIdIndex(rows: Row[], label: string): Map<string, Row> {
  const result = new Map<string, Row>();
  for (const row of rows) {
    if (!row.Id || result.has(row.Id)) throw new InputError(`${label}: IDs must be nonblank and unique.`);
    result.set(row.Id, row);
  }
  return result;
}

export function maskAccount(account: string): string {
  return `•••• ${account.replace(/[\s-]/g, "").slice(-4) || "????"}`;
}

export function primaryName(value: string): string {
  const [last, first] = value.split(",");
  return first ? `${first.trim()} ${last!.trim()}` : value;
}

function nearAccount(a: string, b: string): boolean {
  if (a === b) return false;
  if (a.length !== b.length) {
    const shorter = a.length < b.length ? a : b;
    const longer = a.length < b.length ? b : a;
    if (longer.length !== shorter.length + 1) return false;
    let prefix = 0;
    while (prefix < shorter.length && shorter[prefix] === longer[prefix]) prefix++;
    return shorter.slice(prefix) === longer.slice(prefix + 1);
  }
  const differences: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differences.push(i);
  if (differences.length === 1) return true;
  if (differences.length !== 2) return false;
  const [i, j] = differences as [number, number];
  return j === i + 1 && a[i] === b[j] && a[j] === b[i];
}

export function ownerAgrees(owner: string, household: string): boolean {
  const tokens = nameTokens(owner);
  const householdTokens = new Set(nameTokens(household));
  return tokens.length >= 2 && tokens.every(token => householdTokens.has(token));
}

export function findCandidates(
  account: string | null, custodian: string, owner: string, crm: Row[], households: Map<string, Row>,
): MatchCandidate[] {
  if (!account) return [];
  return crm.flatMap(row => {
    const candidateAccount = normalizeAccount(row.Account_Number__c!);
    if (!candidateAccount) return [];
    const candidateCustodian = normalizeCustodian(row.Custodian__c!);
    const household = households.get(row.Household__c!)?.Name || "Missing household";
    let reason = "";
    if (candidateAccount === account && candidateCustodian !== custodian) reason = "Same account number, different custodian. Verify CRM custodian or a transfer.";
    else if (candidateCustodian === custodian && nearAccount(account, candidateAccount)) reason = "One-character substitution, insertion/deletion, or adjacent transposition. Verify the complete account identifier; no automatic link was made.";
    else if (ownerAgrees(owner, household)) reason = "Primary-owner name appears in this household. Name similarity is not proof of account identity.";
    if (!reason) return [];
    return [{
      crmId: row.Id!, accountNumber: maskAccount(candidateAccount), custodian: candidateCustodian,
      household, reason,
    }];
  }).sort((a, b) => {
    const priority = (candidate: MatchCandidate) => candidate.reason.startsWith("Same") ? 0 : candidate.reason.startsWith("One") ? 1 : 2;
    return priority(a) - priority(b) || a.crmId.localeCompare(b.crmId);
  }).slice(0, 5);
}
