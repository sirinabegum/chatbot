import { readFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const QUERY = `
WITH staged_shipments AS (
  SELECT
    s.shipment_id,
    s.route_id,
    s.status
  FROM shipments s
  WHERE s.status IN ('Staged', 'In Transit')
)
SELECT
  i.warehouse_id,
  w.city || ', ' || w.state AS warehouse_name,
  i.sku,
  i.sku_category,
  i.on_hand_units,
  i.reorder_point,
  COALESCE(COUNT(ss.shipment_id), 0) AS pending_shipments
FROM inventory i
JOIN warehouses w ON i.warehouse_id = w.warehouse_id
LEFT JOIN routes r ON r.origin_id = i.warehouse_id
LEFT JOIN staged_shipments ss ON ss.route_id = r.route_id
GROUP BY i.warehouse_id, warehouse_name, i.sku, i.sku_category, i.on_hand_units, i.reorder_point
ORDER BY pending_shipments DESC, i.on_hand_units ASC
LIMIT 100;
`;

async function main() {
  const SQL = await initSqlJs({
    locateFile: (file) => `node_modules/sql.js/dist/${file}`,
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

