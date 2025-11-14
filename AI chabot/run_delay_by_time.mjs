import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  strftime('%w', scheduled_departure) AS day_of_week,
  strftime('%H', scheduled_departure) AS hour,
  delay_reason,
  COUNT(*) AS cases,
  AVG(delay_minutes) AS avg_delay
FROM shipments
WHERE delay_minutes > 15
GROUP BY day_of_week, hour, delay_reason
ORDER BY cases DESC;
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

