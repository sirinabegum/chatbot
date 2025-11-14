## SQL Prompts for Delay Pattern Detection and Optimization Reasoning

### Prompt 1 · Route-Level Delay Hotspots
**SQL**
```sql
WITH route_delay AS (
  SELECT
    route_id,
    strftime('%w', scheduled_arrival) AS dow,
    AVG(delay_minutes) AS avg_delay,
    COUNT(*) AS trip_count
  FROM shipments
  WHERE status = 'Delivered'
  GROUP BY route_id, dow
)
SELECT
  r.route_id,
  w1.city || ' ➜ ' || w2.city AS lane,
  dow,
  avg_delay,
  trip_count
FROM route_delay r
JOIN routes rt ON r.route_id = rt.route_id
JOIN warehouses w1 ON rt.origin_id = w1.warehouse_id
JOIN warehouses w2 ON rt.destination_id = w2.warehouse_id
WHERE avg_delay > 30
ORDER BY avg_delay DESC;
```
**AI reasoning notes**
- Flag the worst routes/days and connect to congestion index or weather seasonality.
- Recommend tactical mitigations (depart earlier, resequence loads, stage relief vehicles) per lane/day combo.

### Prompt 2 · Driver Fatigue vs Delay Risk
**SQL**
```sql
SELECT
  s.driver_id,
  AVG(ds.hours_worked) AS avg_shift_hours,
  AVG(CASE WHEN ds.overtime_flag = 1 THEN delay_minutes END) AS avg_delay_overtime,
  AVG(CASE WHEN ds.overtime_flag = 0 THEN delay_minutes END) AS avg_delay_regular,
  SUM(CASE WHEN ds.break_compliance = 0 THEN 1 ELSE 0 END) AS missed_breaks
FROM shipments s
JOIN driver_shifts ds
  ON s.driver_id = ds.driver_id
 AND DATE(s.scheduled_departure) = ds.shift_date
GROUP BY s.driver_id
HAVING avg_delay_overtime > avg_delay_regular;
```
**AI reasoning notes**
- Quantify how overtime or missed breaks correlate with punctuality.
- Suggest staffing or dispatching adjustments (swap drivers, enforce breaks) for affected drivers.

### Prompt 3 · Warehouse Inventory Strain and Downstream Delays
**SQL**
```sql
WITH low_stock AS (
  SELECT warehouse_id, sku, on_hand_units, reorder_point
  FROM inventory
  WHERE on_hand_units < reorder_point
),
outbound AS (
  SELECT route_id, COUNT(*) AS outbound_trips
  FROM shipments
  WHERE status IN ('Delivered', 'In Transit')
  GROUP BY route_id
)
SELECT
  ls.warehouse_id,
  w.city,
  COUNT(DISTINCT ls.sku) AS skus_below_reorder,
  AVG(s.delay_minutes) AS avg_delay_from_site,
  SUM(o.outbound_trips) AS weekly_trips
FROM low_stock ls
JOIN warehouses w ON w.warehouse_id = ls.warehouse_id
JOIN routes r ON r.origin_id = ls.warehouse_id
JOIN outbound o ON r.route_id = o.route_id
JOIN shipments s ON s.route_id = r.route_id
GROUP BY ls.warehouse_id
ORDER BY avg_delay_from_site DESC;
```
**AI reasoning notes**
- Determine if low inventory or pick-pack strain aligns with extra delays.
- Recommend rebalancing stock or temporary labor shifts to the affected warehouse.

### Prompt 4 · Fuel Inefficiency Alerts vs Delay Clusters
**SQL**
```sql
WITH latest_fuel AS (
  SELECT
    vehicle_id,
    AVG(liters_used) AS avg_liters,
    SUM(tire_pressure_alert) AS tire_alerts,
    AVG(fuel_cost) AS avg_cost
  FROM fuel_logs
  WHERE log_date >= DATE('now', '-21 days')
  GROUP BY vehicle_id
),
vehicle_delays AS (
  SELECT vehicle_id, AVG(delay_minutes) AS avg_delay
  FROM shipments
  GROUP BY vehicle_id
)
SELECT
  v.vehicle_id,
  v.model,
  lf.avg_liters,
  lf.avg_cost,
  lf.tire_alerts,
  vd.avg_delay
FROM vehicles v
JOIN latest_fuel lf ON v.vehicle_id = lf.vehicle_id
JOIN vehicle_delays vd ON v.vehicle_id = vd.vehicle_id
WHERE lf.tire_alerts > 2 OR lf.avg_liters > (
  SELECT AVG(avg_liters) FROM latest_fuel
)
ORDER BY vd.avg_delay DESC;
```
**AI reasoning notes**
- Link mechanical or maintenance flags (fuel spikes, tire alerts) with chronic lateness.
- Recommend predictive maintenance windows or reassigning high-risk assets to slack routes.

### Prompt 5 · Delay Root-Cause Narrative
**SQL**
```sql
SELECT
  delay_reason,
  COUNT(*) AS occurrences,
  AVG(delay_minutes) AS avg_minutes,
  SUM(CASE WHEN priority = 'Critical' THEN 1 ELSE 0 END) AS critical_hits
FROM shipments
GROUP BY delay_reason
ORDER BY occurrences DESC;
```
**AI reasoning notes**
- Use counts + severities to build a narrative of top systemic causes.
- Map each cause to operational levers (traffic data partnerships, weather buffers, mechanical inspections).

Use these prompts sequentially: start with hotspot detection, correlate with driver and asset factors, then apply AI reasoning to prioritize the most impactful corrective actions.

