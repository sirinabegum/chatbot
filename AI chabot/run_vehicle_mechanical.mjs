import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  v.vehicle_id,
  v.model AS vehicle_model,
  COUNT(*) AS mechanical_cases,
  AVG(s.delay_minutes) AS avg_delay
FROM shipments s
JOIN vehicles v ON s.vehicle_id = v.vehicle_id
WHERE s.delay_reason = 'Mechanical'
GROUP BY v.vehicle_id, v.model
ORDER BY mechanical_cases DESC, avg_delay DESC;
`;

async function main() {
  const SQL = await initSqlJs({
    locateFile: (file) => "node_modules/sql.js/dist/" + file,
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

