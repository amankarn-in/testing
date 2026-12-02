"""Incremental reporting lab using synthetic ERP CSV snapshots and SQLite."""

import argparse
import csv
import json
import sqlite3
from datetime import date, datetime, timezone
from pathlib import Path


def read_orders(source):
    orders = {}
    with Path(source).open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        required = {"order_id", "amount_cents", "order_date", "updated_at", "currency", "status"}
        if not required.issubset(reader.fieldnames or []):
            raise ValueError("Source is missing required CSV columns")
        for line, row in enumerate(reader, start=2):
            try:
                order_id = int(row["order_id"])
                amount = int(row["amount_cents"])
                order_date = date.fromisoformat(row["order_date"])
                updated = datetime.fromisoformat(row["updated_at"].replace("Z", "+00:00"))
                if updated.tzinfo is None:
                    raise ValueError("updated_at requires a timezone")
                currency = row["currency"]
                status = row["status"]
                if order_id <= 0 or amount < 0 or currency not in {"INR", "USD"}:
                    raise ValueError("invalid ID, amount, or supported currency")
                if status not in {"confirmed", "cancelled"}:
                    raise ValueError("unsupported status")
                if order_date > updated.date():
                    raise ValueError("order date follows update time")
                record = (order_id, order_date.isoformat(), currency, amount, status,
                          updated.astimezone(timezone.utc).isoformat())
                previous = orders.get(order_id)
                if previous and previous[-1] == record[-1] and previous != record:
                    raise ValueError("conflicting versions at the same timestamp")
                if previous is None or record[-1] > previous[-1]:
                    orders[order_id] = record
            except (KeyError, TypeError, ValueError) as error:
                raise ValueError(f"Invalid CSV row {line}: {error}") from error
    return list(orders.values())


def run(source, database, reconcile=False):
    # Validate the complete extraction before opening the destination database.
    orders = read_orders(source)
    connection = sqlite3.connect(database)
    try:
        with connection:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute("""CREATE TABLE IF NOT EXISTS orders (
                order_id INTEGER PRIMARY KEY, order_date TEXT NOT NULL,
                currency TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
                status TEXT NOT NULL, updated_at TEXT NOT NULL)""")
            connection.execute("CREATE TABLE IF NOT EXISTS pipeline_state (name TEXT PRIMARY KEY, value TEXT NOT NULL)")
            saved = connection.execute("SELECT value FROM pipeline_state WHERE name = 'watermark'").fetchone()
            watermark = saved[0] if saved else ""
            candidates = [row for row in orders if reconcile or row[-1] >= watermark]
            before = connection.total_changes
            for row in candidates:
                connection.execute("""INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(order_id) DO UPDATE SET
                    order_date=excluded.order_date, currency=excluded.currency,
                    amount_cents=excluded.amount_cents, status=excluded.status,
                    updated_at=excluded.updated_at
                    WHERE excluded.updated_at > orders.updated_at OR
                    (excluded.updated_at = orders.updated_at AND
                    (excluded.order_date != orders.order_date OR excluded.currency != orders.currency OR
                    excluded.amount_cents != orders.amount_cents OR excluded.status != orders.status))""", row)
            changed = connection.total_changes - before
            newest = max([watermark] + [row[-1] for row in orders])
            connection.execute("""INSERT INTO pipeline_state VALUES ('watermark', ?)
                ON CONFLICT(name) DO UPDATE SET value=excluded.value""", (newest,))
            totals = connection.execute("""SELECT substr(order_date, 1, 7), currency,
                count(*), sum(amount_cents) FROM orders WHERE status = 'confirmed'
                GROUP BY substr(order_date, 1, 7), currency ORDER BY 1, 2""").fetchall()
        return {
            "source_records": len(orders), "processed_records": len(candidates),
            "changed_records": changed, "watermark": newest,
            "revenue": [{"month": month, "currency": currency, "orders": count,
                         "amount_cents": total} for month, currency, count, total in totals]
        }
    finally:
        connection.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--database", default="warehouse.sqlite", type=Path)
    parser.add_argument("--reconcile", action="store_true", help="Re-read all source records, including late older updates")
    args = parser.parse_args()
    try:
        print(json.dumps(run(args.source, args.database, args.reconcile), indent=2))
    except (ValueError, OSError, sqlite3.Error) as error:
        parser.exit(1, f"Pipeline failed: {error}\n")
