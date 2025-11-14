import random
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from typing import List, Tuple

DB_PATH = Path("logistics.db")
RANDOM_SEED = 42

random.seed(RANDOM_SEED)


def daterange(days: int) -> List[datetime]:
    today = datetime.utcnow().date()
    return [datetime.combine(today - timedelta(days=offset), datetime.min.time()) for offset in range(days)]


def create_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS vehicles (
            vehicle_id TEXT PRIMARY KEY,
            model TEXT,
            capacity_kg INTEGER,
            fuel_type TEXT,
            avg_consumption_l_per_100km REAL
        );

        CREATE TABLE IF NOT EXISTS drivers (
            driver_id TEXT PRIMARY KEY,
            name TEXT,
            home_base TEXT,
            seniority_years INTEGER
        );

        CREATE TABLE IF NOT EXISTS warehouses (
            warehouse_id TEXT PRIMARY KEY,
            city TEXT,
            state TEXT,
            capacity_m3 INTEGER
        );

        CREATE TABLE IF NOT EXISTS routes (
            route_id TEXT PRIMARY KEY,
            origin_id TEXT REFERENCES warehouses(warehouse_id),
            destination_id TEXT REFERENCES warehouses(warehouse_id),
            distance_km REAL,
            typical_congestion_index REAL
        );

        CREATE TABLE IF NOT EXISTS inventory (
            warehouse_id TEXT REFERENCES warehouses(warehouse_id),
            sku TEXT,
            sku_category TEXT,
            on_hand_units INTEGER,
            reorder_point INTEGER,
            updated_at TEXT,
            PRIMARY KEY (warehouse_id, sku)
        );

        CREATE TABLE IF NOT EXISTS shipments (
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

        CREATE TABLE IF NOT EXISTS fuel_logs (
            log_id INTEGER PRIMARY KEY AUTOINCREMENT,
            vehicle_id TEXT REFERENCES vehicles(vehicle_id),
            route_id TEXT REFERENCES routes(route_id),
            log_date TEXT,
            liters_used REAL,
            fuel_cost REAL,
            avg_temp_c REAL,
            tire_pressure_alert INTEGER
        );

        CREATE TABLE IF NOT EXISTS driver_shifts (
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
        """
    )


def seed_static_data(conn: sqlite3.Connection) -> Tuple[List[str], List[str], List[str]]:
    vehicles = [
        ("VH-100", "Volvo FH16", 26000, "Diesel", 32.5),
        ("VH-101", "Scania R450", 24000, "Diesel", 30.8),
        ("VH-102", "DAF XF", 22000, "Diesel", 29.4),
        ("VH-103", "MAN TGX", 20000, "Diesel", 28.1),
        ("VH-104", "Rivian EDV", 6000, "Electric", 0.0),
        ("VH-105", "Mercedes Actros", 21000, "Diesel", 27.7),
    ]
    conn.executemany("INSERT OR IGNORE INTO vehicles VALUES (?, ?, ?, ?, ?)", vehicles)

    drivers = [
        ("DR-200", "Lena Ortiz", "Denver", 8),
        ("DR-201", "Marcus Lee", "Phoenix", 5),
        ("DR-202", "Priya Singh", "Salt Lake City", 6),
        ("DR-203", "Noah Zhang", "Dallas", 4),
        ("DR-204", "Emily Carter", "Denver", 7),
        ("DR-205", "Mateo Alvarez", "Phoenix", 3),
    ]
    conn.executemany("INSERT OR IGNORE INTO drivers VALUES (?, ?, ?, ?)", drivers)

    warehouses = [
        ("WH-DEN", "Denver", "CO", 52000),
        ("WH-PHX", "Phoenix", "AZ", 48000),
        ("WH-SLC", "Salt Lake City", "UT", 36000),
        ("WH-DFW", "Dallas", "TX", 60000),
        ("WH-ABQ", "Albuquerque", "NM", 30000),
    ]
    conn.executemany("INSERT OR IGNORE INTO warehouses VALUES (?, ?, ?, ?)", warehouses)

    routes = [
        ("RT-001", "WH-DEN", "WH-PHX", 947, 0.72),
        ("RT-002", "WH-PHX", "WH-DFW", 1066, 0.65),
        ("RT-003", "WH-DEN", "WH-SLC", 840, 0.40),
        ("RT-004", "WH-DFW", "WH-ABQ", 1040, 0.58),
        ("RT-005", "WH-SLC", "WH-PHX", 968, 0.55),
        ("RT-006", "WH-ABQ", "WH-DEN", 708, 0.30),
    ]
    conn.executemany("INSERT OR IGNORE INTO routes VALUES (?, ?, ?, ?, ?)", routes)

    return [v[0] for v in vehicles], [d[0] for d in drivers], [r[0] for r in routes]


def generate_inventory(conn: sqlite3.Connection) -> None:
    product_catalog = [
        ("SKU-1000", "Pharma"),
        ("SKU-1001", "Electronics"),
        ("SKU-1002", "Apparel"),
        ("SKU-1003", "Industrial"),
        ("SKU-1004", "Grocery"),
    ]

    warehouses = [row[0] for row in conn.execute("SELECT warehouse_id FROM warehouses")]
    now = datetime.utcnow().isoformat()

    inventory_rows = []
    for wh in warehouses:
        for sku, category in product_catalog:
            base = random.randint(800, 2500)
            fluctuation = random.randint(-200, 300)
            on_hand = max(200, base + fluctuation)
            reorder_point = int(on_hand * random.uniform(0.35, 0.55))
            inventory_rows.append((wh, sku, category, on_hand, reorder_point, now))

    conn.executemany("INSERT OR REPLACE INTO inventory VALUES (?, ?, ?, ?, ?, ?)", inventory_rows)


def random_delay() -> Tuple[int, str]:
    reasons = [
        ("Traffic", (30, 120)),
        ("Weather", (20, 90)),
        ("Mechanical", (45, 180)),
        ("Dock Congestion", (15, 60)),
        ("Driver Hours Reset", (60, 240)),
        ("None", (0, 0)),
    ]
    reason, window = random.choices(reasons, weights=[0.3, 0.2, 0.15, 0.2, 0.1, 0.05])[0]
    if reason == "None":
        return 0, "On schedule"
    return random.randint(*window), reason


def generate_shipments(conn: sqlite3.Connection, routes: List[str], vehicles: List[str], drivers: List[str]) -> None:
    shipments = []
    date_series = daterange(35)
    shipment_counter = 3000

    for day in date_series:
        shipments_per_day = random.randint(6, 12)
        for _ in range(shipments_per_day):
            route_id = random.choice(routes)
            vehicle_id = random.choice(vehicles)
            driver_id = random.choice(drivers)
            scheduled_departure = day + timedelta(hours=random.randint(4, 20))
            distance_km = conn.execute("SELECT distance_km FROM routes WHERE route_id = ?", (route_id,)).fetchone()[0]
            planned_hours = distance_km / random.uniform(55, 70)
            scheduled_arrival = scheduled_departure + timedelta(hours=planned_hours)

            delay_minutes, reason = random_delay()
            actual_departure = scheduled_departure + timedelta(minutes=random.randint(-15, 45))
            actual_arrival = scheduled_arrival + timedelta(minutes=delay_minutes + random.randint(-10, 25))

            shipments.append(
                (
                    f"SH-{shipment_counter}",
                    route_id,
                    vehicle_id,
                    driver_id,
                    scheduled_departure.isoformat(),
                    actual_departure.isoformat(),
                    scheduled_arrival.isoformat(),
                    actual_arrival.isoformat(),
                    delay_minutes,
                    reason,
                    random.randint(4000, 23000),
                    random.choice(["Critical", "High", "Normal"]),
                    random.choice(["Delivered", "In Transit", "Staged"]),
                )
            )
            shipment_counter += 1

    conn.executemany(
        """
        INSERT OR REPLACE INTO shipments
        (shipment_id, route_id, vehicle_id, driver_id, scheduled_departure, actual_departure,
         scheduled_arrival, actual_arrival, delay_minutes, delay_reason, cargo_kg, priority, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        shipments,
    )


def generate_fuel_logs(conn: sqlite3.Connection, routes: List[str], vehicles: List[str]) -> None:
    logs = []
    days = daterange(35)
    fuel_price_per_l = 1.12  # USD

    for day in days:
        for vehicle in vehicles:
            route_id = random.choice(routes)
            distance = conn.execute("SELECT distance_km FROM routes WHERE route_id = ?", (route_id,)).fetchone()[0]
            efficiency = conn.execute("SELECT avg_consumption_l_per_100km FROM vehicles WHERE vehicle_id = ?", (vehicle,)).fetchone()[0]
            if efficiency == 0:
                liters_used = distance * random.uniform(0.9, 1.1) / 100  # electric conversion proxy
            else:
                liters_used = (distance * efficiency / 100) * random.uniform(0.85, 1.15)
            fuel_cost = round(liters_used * fuel_price_per_l, 2)
            avg_temp = random.uniform(5, 42)
            tire_alert = 1 if random.random() < 0.08 else 0

            logs.append(
                (
                    vehicle,
                    route_id,
                    day.date().isoformat(),
                    round(liters_used, 2),
                    fuel_cost,
                    round(avg_temp, 1),
                    tire_alert,
                )
            )

    conn.executemany(
        """
        INSERT INTO fuel_logs (vehicle_id, route_id, log_date, liters_used, fuel_cost, avg_temp_c, tire_pressure_alert)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        logs,
    )


def generate_driver_shifts(conn: sqlite3.Connection, vehicles: List[str], drivers: List[str]) -> None:
    shifts = []
    days = daterange(35)

    for day in days:
        for driver in drivers:
            vehicle = random.choice(vehicles)
            shift_start_hour = random.choice([4, 6, 8, 12, 18])
            shift_start = datetime.combine(day.date(), datetime.min.time()) + timedelta(hours=shift_start_hour)
            hours_worked = random.uniform(9, 13)
            shift_end = shift_start + timedelta(hours=hours_worked)
            overtime = 1 if hours_worked > 11 else 0
            break_compliance = 1 if random.random() > 0.1 else 0

            shifts.append(
                (
                    driver,
                    vehicle,
                    day.date().isoformat(),
                    shift_start.isoformat(),
                    shift_end.isoformat(),
                    round(hours_worked, 2),
                    overtime,
                    break_compliance,
                )
            )

    conn.executemany(
        """
        INSERT INTO driver_shifts
        (driver_id, vehicle_id, shift_date, shift_start, shift_end, hours_worked, overtime_flag, break_compliance)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        shifts,
    )


def main() -> None:
    if DB_PATH.exists():
        DB_PATH.unlink()

    with sqlite3.connect(DB_PATH) as conn:
        create_tables(conn)
        vehicles, drivers, routes = seed_static_data(conn)
        generate_inventory(conn)
        generate_shipments(conn, routes, vehicles, drivers)
        generate_fuel_logs(conn, routes, vehicles)
        generate_driver_shifts(conn, vehicles, drivers)
        conn.commit()

    print(f"Generated dataset at {DB_PATH.resolve()}")


if __name__ == "__main__":
    main()

