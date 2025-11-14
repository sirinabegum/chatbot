import fs from "node:fs";
import initSqlJs from "sql.js";

const SQL = await initSqlJs({
  locateFile: (file) => "node_modules/sql.js/dist/" + file,
});

const db = new SQL.Database(new Uint8Array(fs.readFileSync("logistics.db")));

function runQuery(label, query) {
  const [result] = db.exec(query);
  if (!result) {
    console.log(`${label}: no rows`);
    return;
  }
  const { columns, values } = result;
  console.log(`\n${label}`);
  console.table(values.map((row) => Object.fromEntries(row.map((val, idx) => [columns[idx], val]))));
}

runQuery(
  ".tables",
  "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
);

runQuery(
  "SELECT * FROM shipments LIMIT 20",
  "SELECT * FROM shipments LIMIT 20;"
);

