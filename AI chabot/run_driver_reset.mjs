import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  d.driver_id,
  d.name,
  COUNT(*) AS reset_cases,
  AVG(s.delay_minutes) AS avg_delay
FROM shipments s
JOIN drivers d ON s.driver_id = d.driver_id
WHERE s.delay_reason = 'Driver Hours Reset'
GROUP BY d.driver_id, d.name
ORDER BY reset_cases DESC, avg_delay DESC;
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

