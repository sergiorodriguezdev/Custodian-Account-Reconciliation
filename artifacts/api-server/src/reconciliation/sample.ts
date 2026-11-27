import fidelity from "../../../../data/fidelity_accounts_2026-11-06_1795802873008.csv";
import schwab from "../../../../data/schwab_balances_20261030_1795802873009.csv";
import financialAccounts from "../../../../data/sf_financial_accounts_1795802873009.csv";
import households from "../../../../data/sf_households_1795802873009.csv";
import repCodes from "../../../../data/rep_codes_1795802873009.csv";
import type { CsvInput } from "@workspace/api-zod";

export const sampleFiles: CsvInput[] = [
  { role: "fidelity", name: "fidelity_accounts_2026-11-06.csv", content: fidelity },
  { role: "schwab", name: "schwab_balances_20261030.csv", content: schwab },
  { role: "financialAccounts", name: "sf_financial_accounts.csv", content: financialAccounts },
  { role: "households", name: "sf_households.csv", content: households },
  { role: "repCodes", name: "rep_codes.csv", content: repCodes },
];
