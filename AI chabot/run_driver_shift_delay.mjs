import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  ds.driver_id,
  d.name,
  ds.shift_date,
  ds.hours_worked AS shift_duration_hours,
  AVG(s.delay_minutes) AS avg_delay
FROM driver_shifts ds
JOIN drivers d ON ds.driver_id = d.driver_id
JOIN shipments s
  ON s.driver_id = ds.driver_id
 AND DATE(s.scheduled_departure) = ds.shift_date
GROUP BY ds.driver_id, ds.shift_date, ds.hours_worked
ORDER BY avg_delay DESC
LIMIT 100;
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

