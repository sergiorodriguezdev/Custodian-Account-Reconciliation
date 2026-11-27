import { fileURLToPath } from "node:url";
import { loadFiles, readSourceDirectory } from "@workspace/ingestion";
import { pool } from "@workspace/db";

try {
  const files = await readSourceDirectory(fileURLToPath(new URL("../../data/", import.meta.url)));
  const summary = await loadFiles(files);
  // Counts and internal batch IDs only. Never print source rows or database credentials.
  console.info(JSON.stringify(summary, null, 2));
} catch {
  console.error("Data import failed. The transaction was rolled back; no partial batch was saved. Check schema setup and source CSV structure.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
