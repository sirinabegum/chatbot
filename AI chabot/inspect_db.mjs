import fs from "node:fs";
import initSqlJs from "sql.js";

const SQL = await initSqlJs({
  locateFile: (file) => "node_modules/sql.js/dist/" + file,
});

const fileBuffer = fs.readFileSync("logistics.db");
const db = new SQL.Database(new Uint8Array(fileBuffer));

const res = db.exec("SELECT name FROM sqlite_master WHERE type='table';");
console.log(JSON.stringify(res, null, 2));

