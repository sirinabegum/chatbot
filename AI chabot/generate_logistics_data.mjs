import { writeFile } from "node:fs/promises";
import initSqlJs from "sql.js";

const RANDOM_SEED = 42;
let seed = RANDOM_SEED;
function random() {
  // Simple LCG for deterministic results
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

const randInt = (min, max) => Math.floor(random() * (max - min + 1)) + min;
const randFloat = (min, max) => random() * (max - min) + min;
const choice = (arr) => arr[randInt(0, arr.length - 1)];

const today = new Date();
const daysBack = 35;
const daySeries = Array.from({ length: daysBack }, (_, idx) => {
  const d = new Date(today);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - idx);
  return d;
});

const vehicles = [
  ["VH-100", "Volvo FH16", 26000, "Diesel", 32.5],
  ["VH-101", "Scania R450", 24000, "Diesel", 30.8],
  ["VH-102", "DAF XF", 22000, "Diesel", 29.4],
  ["VH-103", "MAN TGX", 20000, "Diesel", 28.1],
  ["VH-104", "Rivian EDV", 6000, "Electric", 0.0],
  ["VH-105", "Mercedes Actros", 21000, "Diesel", 27.7],
];

const drivers = [
  ["DR-200", "Lena Ortiz", "Denver", 8],
  ["DR-201", "Marcus Lee", "Phoenix", 5],
  ["DR-202", "Priya Singh", "Salt Lake City", 6],
  ["DR-203", "Noah Zhang", "Dallas", 4],
  ["DR-204", "Emily Carter", "Denver", 7],
  ["DR-205", "Mateo Alvarez", "Phoenix", 3],
];

const warehouses = [
  ["WH-DEN", "Denver", "CO", 52000],
  ["WH-PHX", "Phoenix", "AZ", 48000],
  ["WH-SLC", "Salt Lake City", "UT", 36000],
  ["WH-DFW", "Dallas", "TX", 60000],
  ["WH-ABQ", "Albuquerque", "NM", 30000],
];

const routes = [
  ["RT-001", "WH-DEN", "WH-PHX", 947, 0.72],
  ["RT-002", "WH-PHX", "WH-DFW", 1066, 0.65],
  ["RT-003", "WH-DEN", "WH-SLC", 840, 0.4],
  ["RT-004", "WH-DFW", "WH-ABQ", 1040, 0.58],
  ["RT-005", "WH-SLC", "WH-PHX", 968, 0.55],
  ["RT-006", "WH-ABQ", "WH-DEN", 708, 0.3],
];
const routeMap = Object.fromEntries(routes.map((r) => [r[0], r]));

const productCatalog = [
  ["SKU-1000", "Pharma"],
  ["SKU-1001", "Electronics"],
  ["SKU-1002", "Apparel"],
  ["SKU-1003", "Industrial"],
  ["SKU-1004", "Grocery"],
];

const delayReasons = [
  ["Traffic", 30, 120, 0.3],
  ["Weather", 20, 90, 0.2],
  ["Mechanical", 45, 180, 0.15],
  ["Dock Congestion", 15, 60, 0.2],
  ["Driver Hours Reset", 60, 240, 0.1],
  ["On schedule", 0, 0, 0.05],
];

function pickDelay() {
  const roll = random();
  let cumulative = 0;
  for (const [reason, min, max, weight] of delayReasons) {
    cumulative += weight;
    if (roll <= cumulative) {
      return reason === "On schedule"
        ? [0, "On schedule"]
        : [randInt(min, max), reason];
    }
  }
  return [0, "On schedule"];
}

function iso(date) {
  return new Date(date).toISOString();
}

function generateInventoryRows() {
  const now = new Date().toISOString();
  const rows = [];
  for (const wh of warehouses) {
    for (const sku of productCatalog) {
      const base = randInt(800, 2500);
      const fluct = randInt(-200, 300);
      const onHand = Math.max(200, base + fluct);
      const reorder = Math.floor(onHand * randFloat(0.35, 0.55));
      rows.push([wh[0], sku[0], sku[1], onHand, reorder, now]);
    }
  }
  return rows;
}

function generateShipments() {
  const shipments = [];
  let counter = 3000;
  for (const day of daySeries) {
    const shipmentsToday = randInt(6, 12);
    for (let i = 0; i < shipmentsToday; i += 1) {
      const routeId = choice(routes)[0];
      const vehicleId = choice(vehicles)[0];
      const driverId = choice(drivers)[0];
      const departHour = randInt(4, 20);
      const scheduledDeparture = new Date(day);
      scheduledDeparture.setUTCHours(departHour, randInt(0, 59), 0, 0);

      const distanceKm = routeMap[routeId][3];
      const plannedHours = distanceKm / randFloat(55, 70);
      const scheduledArrival = new Date(scheduledDeparture.getTime() + plannedHours * 3600 * 1000);

      const [delayMinutes, reason] = pickDelay();
      const actualDeparture = new Date(scheduledDeparture.getTime() + randInt(-15, 45) * 60000);
      const arrivalJitter = randInt(-10, 25);
      const actualArrival = new Date(
        scheduledArrival.getTime() + (delayMinutes + arrivalJitter) * 60000
      );

      shipments.push([
        `SH-${counter}`,
        routeId,
        vehicleId,
        driverId,
        iso(scheduledDeparture),
        iso(actualDeparture),
        iso(scheduledArrival),
        iso(actualArrival),
        delayMinutes,
        reason,
        randInt(4000, 23000),
        choice(["Critical", "High", "Normal"]),
        choice(["Delivered", "In Transit", "Staged"]),
      ]);
      counter += 1;
    }
  }
  return shipments;
}

function generateFuelLogs() {
  const logs = [];
  const fuelPrice = 1.12;
  for (const day of daySeries) {
    for (const vehicle of vehicles) {
      const routeId = choice(routes)[0];
      const distance = routeMap[routeId][3];
      const efficiency = vehicle[4];
      const baseLiters =
        efficiency === 0
          ? (distance * randFloat(0.9, 1.1)) / 100
          : (distance * efficiency) / 100;
      const litersUsed = baseLiters * randFloat(0.85, 1.15);
      const cost = Number((litersUsed * fuelPrice).toFixed(2));
      logs.push([
        vehicle[0],
        routeId,
        day.toISOString().slice(0, 10),
        Number(litersUsed.toFixed(2)),
        cost,
        Number(randFloat(5, 42).toFixed(1)),
        random() < 0.08 ? 1 : 0,
      ]);
    }
  }
  return logs;
}

function generateDriverShifts() {
  const shifts = [];
  for (const day of daySeries) {
    for (const driver of drivers) {
      const vehicle = choice(vehicles)[0];
      const startHour = choice([4, 6, 8, 12, 18]);
      const shiftStart = new Date(day);
      shiftStart.setUTCHours(startHour, 0, 0, 0);
      const hoursWorked = randFloat(9, 13);
      const shiftEnd = new Date(shiftStart.getTime() + hoursWorked * 3600 * 1000);
      shifts.push([
        driver[0],
        vehicle,
        day.toISOString().slice(0, 10),
        iso(shiftStart),
        iso(shiftEnd),
        Number(hoursWorked.toFixed(2)),
        hoursWorked > 11 ? 1 : 0,
        random() > 0.1 ? 1 : 0,
      ]);
    }
  }
  return shifts;
}

function runBatch(db, sql, rows) {
  const stmt = db.prepare(sql);
  for (const row of rows) {
    stmt.run(row);
  }
  stmt.free();
}

async function main() {
  const SQL = await initSqlJs({
    locateFile: (file) => `node_modules/sql.js/dist/${file}`,
  });
  const db = new SQL.Database();

  db.run(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE vehicles (
      vehicle_id TEXT PRIMARY KEY,
      model TEXT,
      capacity_kg INTEGER,
      fuel_type TEXT,
      avg_consumption_l_per_100km REAL
    );
    CREATE TABLE drivers (
      driver_id TEXT PRIMARY KEY,
      name TEXT,
      home_base TEXT,
      seniority_years INTEGER
    );
    CREATE TABLE warehouses (
      warehouse_id TEXT PRIMARY KEY,
      city TEXT,
      state TEXT,
      capacity_m3 INTEGER
    );
    CREATE TABLE routes (
      route_id TEXT PRIMARY KEY,
      origin_id TEXT REFERENCES warehouses(warehouse_id),
      destination_id TEXT REFERENCES warehouses(warehouse_id),
      distance_km REAL,
      typical_congestion_index REAL
    );
    CREATE TABLE inventory (
      warehouse_id TEXT REFERENCES warehouses(warehouse_id),
      sku TEXT,
      sku_category TEXT,
      on_hand_units INTEGER,
      reorder_point INTEGER,
      updated_at TEXT,
      PRIMARY KEY (warehouse_id, sku)
    );
    CREATE TABLE shipments (
      shipment_id TEXT PRIMARY KEY,
      route_id TEXT REFERENCES routes(route_id),
      vehicle_id TEXT REFERENCES vehicles(vehicle_id),
      driver_id TEXT REFERENCES drivers(driver_id),
      scheduled_departure TEXT,
      actual_departure TEXT,
      scheduled_arrival TEXT,
      actual_arrival TEXT,
      delay_minutes INTEGER,
      delay_reason TEXT,
      cargo_kg INTEGER,
      priority TEXT,
      status TEXT
    );
    CREATE TABLE fuel_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id TEXT REFERENCES vehicles(vehicle_id),
      route_id TEXT REFERENCES routes(route_id),
      log_date TEXT,
      liters_used REAL,
      fuel_cost REAL,
      avg_temp_c REAL,
      tire_pressure_alert INTEGER
    );
    CREATE TABLE driver_shifts (
      shift_id INTEGER PRIMARY KEY AUTOINCREMENT,
      driver_id TEXT REFERENCES drivers(driver_id),
      vehicle_id TEXT REFERENCES vehicles(vehicle_id),
      shift_date TEXT,
      shift_start TEXT,
      shift_end TEXT,
      hours_worked REAL,
      overtime_flag INTEGER,
      break_compliance INTEGER
    );
  `);

  runBatch(db, "INSERT INTO vehicles VALUES (?, ?, ?, ?, ?)", vehicles);
  runBatch(db, "INSERT INTO drivers VALUES (?, ?, ?, ?)", drivers);
  runBatch(db, "INSERT INTO warehouses VALUES (?, ?, ?, ?)", warehouses);
  runBatch(db, "INSERT INTO routes VALUES (?, ?, ?, ?, ?)", routes);
  runBatch(
    db,
    "INSERT INTO inventory VALUES (?, ?, ?, ?, ?, ?)",
    generateInventoryRows()
  );
  runBatch(
    db,
    `INSERT INTO shipments
      (shipment_id, route_id, vehicle_id, driver_id, scheduled_departure, actual_departure,
       scheduled_arrival, actual_arrival, delay_minutes, delay_reason, cargo_kg, priority, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    generateShipments()
  );
  runBatch(
    db,
    `INSERT INTO fuel_logs
      (vehicle_id, route_id, log_date, liters_used, fuel_cost, avg_temp_c, tire_pressure_alert)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    generateFuelLogs()
  );
  runBatch(
    db,
    `INSERT INTO driver_shifts
      (driver_id, vehicle_id, shift_date, shift_start, shift_end, hours_worked, overtime_flag, break_compliance)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    generateDriverShifts()
  );

  const binaryArray = db.export();
  await writeFile("logistics.db", Buffer.from(binaryArray));
  console.log("Generated logistics.db with synthetic dataset");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

