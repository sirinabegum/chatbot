import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  w.warehouse_id,
  w.city || ', ' || w.state AS warehouse_name,
  COUNT(*) AS congestion_cases,
  AVG(s.delay_minutes) AS avg_delay
FROM shipments s
JOIN routes r ON s.route_id = r.route_id
JOIN warehouses w ON r.destination_id = w.warehouse_id
WHERE s.delay_reason = 'Dock Congestion'
GROUP BY w.warehouse_id, warehouse_name
ORDER BY congestion_cases DESC;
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

