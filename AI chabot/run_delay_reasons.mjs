import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
SELECT
  delay_reason,
  COUNT(*) AS count_delayed,
  AVG(delay_minutes) AS avg_delay
FROM shipments
WHERE delay_minutes > 15
GROUP BY delay_reason
ORDER BY count_delayed DESC, avg_delay DESC
LIMIT 20;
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

