import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const driverId = process.argv[2] ?? "DR-204";

const QUERY = `
WITH shift_shipments AS (
  SELECT
    driver_id,
    DATE(scheduled_departure) AS shift_date,
    COUNT(*) AS shipments_count,
    AVG(delay_minutes) AS avg_delay,
    SUM(CASE WHEN delay_minutes > 15 THEN 1 ELSE 0 END) AS delayed_count
  FROM shipments
  GROUP BY driver_id, DATE(scheduled_departure)
)
SELECT
  ds.driver_id,
  ds.shift_date,
  ds.shift_start,
  ds.shift_end,
  ds.hours_worked,
  ds.overtime_flag,
  ds.break_compliance,
  COALESCE(ss.shipments_count, 0) AS shipments_count,
  COALESCE(ss.avg_delay, 0) AS avg_delay,
  COALESCE(ss.delayed_count, 0) AS delayed_count
FROM driver_shifts ds
LEFT JOIN shift_shipments ss
  ON ds.driver_id = ss.driver_id
 AND ds.shift_date = ss.shift_date
WHERE ds.driver_id = :driverId
ORDER BY ds.shift_date;
`;

async function main() {
  const SQL = await initSqlJs({
    locateFile: (file) => "node_modules/sql.js/dist/" + file,
  });
  const dbBytes = await readFile("logistics.db");
  const db = new SQL.Database(new Uint8Array(dbBytes));

  const stmt = db.prepare(QUERY);
  stmt.bind({ ":driverId": driverId });

  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();

  if (rows.length === 0) {
    console.log(`No shift records found for driver ${driverId}`);
    return;
  }

  console.table(rows);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

