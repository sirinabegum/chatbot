import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
WITH shift_summary AS (
  SELECT
    ds.driver_id,
    ds.shift_date,
    ds.hours_worked,
    COALESCE(SUM(r.distance_km), 0) AS distance_km,
    COUNT(s.shipment_id) AS stops
  FROM driver_shifts ds
  LEFT JOIN shipments s
    ON ds.driver_id = s.driver_id
   AND DATE(s.scheduled_departure) = ds.shift_date
  LEFT JOIN routes r ON s.route_id = r.route_id
  GROUP BY ds.driver_id, ds.shift_date, ds.hours_worked
)
SELECT
  driver_id,
  shift_date,
  hours_worked,
  distance_km,
  stops,
  ROUND((hours_worked / 11.0) + (distance_km / 500.0) + (stops / 8.0), 3) AS driver_fatigue_score
FROM shift_summary
ORDER BY driver_fatigue_score DESC
LIMIT 50;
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

