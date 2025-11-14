import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const queries = `
-- list tables
SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;

-- basic row counts for the core tables
SELECT 'vehicles' AS table_name, COUNT(*) AS row_count FROM vehicles
UNION ALL SELECT 'routes', COUNT(*) FROM routes
UNION ALL SELECT 'shipments', COUNT(*) FROM shipments
UNION ALL SELECT 'fuel_logs', COUNT(*) FROM fuel_logs
UNION ALL SELECT 'inventory', COUNT(*) FROM inventory
UNION ALL SELECT 'driver_shifts', COUNT(*) FROM driver_shifts;

-- check for nulls in key columns (example)
SELECT COUNT(*) AS null_driver_ids FROM driver_shifts WHERE driver_id IS NULL;
SELECT COUNT(*) AS null_shipments_route FROM shipments WHERE route_id IS NULL;
`;

async function main() {
  const SQL = await initSqlJs({
    locateFile: (file) => `node_modules/sql.js/dist/${file}`,
  });
  const dbFile = await readFile("logistics.db");
  const db = new SQL.Database(new Uint8Array(dbFile));

const cleaned = queries
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("--"))
  .join(" ");

const statements = cleaned
  .split(";")
  .map((stmt) => stmt.trim())
  .filter(Boolean);

  for (const stmt of statements) {
    const result = db.exec(stmt);
    if (result.length === 0) {
      console.log("Statement executed (no rows):", stmt);
      continue;
    }
    const { columns, values } = result[0];
    console.log(`\nQuery: ${stmt}`);
    console.table(values.map((row) => Object.fromEntries(row.map((val, i) => [columns[i], val]))));
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

