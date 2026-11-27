import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { SourceRole } from "@workspace/db/schema";
import type { FileInput } from "./transform";

const prefixes: Record<SourceRole, string> = {
  fidelity: "fidelity_accounts_", schwab: "schwab_balances_",
  financialAccounts: "sf_financial_accounts_", households: "sf_households_", repCodes: "rep_codes_",
};
export async function readSourceDirectory(directory: string): Promise<FileInput[]> {
  const entries = await readdir(directory);
  return Promise.all((Object.entries(prefixes) as [SourceRole, string][]).map(async ([role, prefix]) => {
    const names = entries.filter(name => name.startsWith(prefix) && name.endsWith(".csv"));
    if (names.length !== 1) throw new Error(`Expected exactly one ${role} CSV in the data directory.`);
    const fileName = names[0]!;
    const bytes = await readFile(path.join(directory, fileName));
    const content = bytes.toString("utf8");
    if (!Buffer.from(content, "utf8").equals(bytes)) throw new Error(`${role}: invalid UTF-8; refusing a lossy import.`);
    return { role, fileName, content };
  }));
}
