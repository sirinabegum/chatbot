import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  s.route_id,
  w1.city || ' ➜ ' || w2.city AS route_name,
  s.delay_reason,
  COUNT(*) AS cases,
  AVG(s.delay_minutes) AS avg_delay
FROM shipments s
JOIN routes r ON s.route_id = r.route_id
JOIN warehouses w1 ON r.origin_id = w1.warehouse_id
JOIN warehouses w2 ON r.destination_id = w2.warehouse_id
WHERE s.delay_minutes > 15
GROUP BY s.route_id, route_name, s.delay_reason
ORDER BY cases DESC, avg_delay DESC;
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

