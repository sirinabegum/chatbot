import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  f.vehicle_id,
  v.model AS vehicle_model,
  SUM(f.liters_used) AS total_liters,
  SUM(r.distance_km) AS total_km,
  ROUND(SUM(f.liters_used) / NULLIF(SUM(r.distance_km), 0), 4) AS liters_per_km
FROM fuel_logs f
JOIN vehicles v ON f.vehicle_id = v.vehicle_id
JOIN routes r ON f.route_id = r.route_id
GROUP BY f.vehicle_id, v.model
ORDER BY liters_per_km DESC
LIMIT 50;
`;

async function main() {
  const SQL = await initSqlJs({
    locateFile: (file) => `node_modules/sql.js/dist/${file}`,
  });
  const dbBytes = await readFile("logistics.db");
  const db = new SQL.Database(new Uint8Array(dbBytes));

  const [result] = db.exec(QUERY);
  if (!result) {
    console.log("No rows returned");
    return;
  }
  const { columns, values } = result;
  console.table(values.map((row) => Object.fromEntries(row.map((val, idx) => [columns[idx], val]))));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

