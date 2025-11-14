import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  s.route_id,
  w1.city || ' ➜ ' || w2.city AS route_name,
  DATE(s.scheduled_departure) AS day,
  COUNT(*) AS shipments_count,
  AVG(s.delay_minutes) AS avg_delay,
  SUM(CASE WHEN s.delay_minutes > 0 THEN 1 ELSE 0 END) AS delayed_count
FROM shipments s
JOIN routes r ON s.route_id = r.route_id
JOIN warehouses w1 ON r.origin_id = w1.warehouse_id
JOIN warehouses w2 ON r.destination_id = w2.warehouse_id
GROUP BY s.route_id, day
ORDER BY avg_delay DESC, shipments_count DESC
LIMIT 50;
`;

async function main() {
  const SQL = await initSqlJs({
    locateFile: (file) => `node_modules/sql.js/dist/${file}`,
  });
  const dbBinary = await readFile("logistics.db");
  const db = new SQL.Database(new Uint8Array(dbBinary));

  const [result] = db.exec(QUERY);
  if (!result) {
    console.log("No rows returned.");
    return;
  }

  const { columns, values } = result;
  console.table(values.map((row) => Object.fromEntries(row.map((val, idx) => [columns[idx], val]))));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

