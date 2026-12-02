import sqlite3
import tempfile
import unittest
from pathlib import Path

from pipeline import run


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.database = Path(self.temp.name) / "warehouse.sqlite"
        self.examples = Path(__file__).parent

    def test_repeat_load_keeps_one_record_per_order(self):
        first = run(self.examples / "orders.csv", self.database)
        second = run(self.examples / "orders.csv", self.database)
        self.assertEqual(second["changed_records"], 0)
        self.assertEqual(first["revenue"], second["revenue"])
        with sqlite3.connect(self.database) as connection:
            self.assertEqual(connection.execute("SELECT count(*) FROM orders").fetchone()[0], 3)

    def test_updates_and_currencies_are_handled_separately(self):
        run(self.examples / "orders.csv", self.database)
        result = run(self.examples / "orders-updated.csv", self.database)
        self.assertEqual(result["changed_records"], 2)
        self.assertEqual(result["revenue"], [
            {"month": "2026-11", "currency": "INR", "orders": 2, "amount_cents": 210000},
            {"month": "2026-11", "currency": "USD", "orders": 1, "amount_cents": 6000}
        ])

    def test_invalid_batch_preserves_watermark_and_records(self):
        before = run(self.examples / "orders.csv", self.database)
        invalid = Path(self.temp.name) / "invalid.csv"
        invalid.write_text((self.examples / "orders-updated.csv").read_text().replace("90000", "-1"))
        with self.assertRaises(ValueError):
            run(invalid, self.database)
        self.assertEqual(run(self.examples / "orders.csv", self.database)["revenue"], before["revenue"])
        with sqlite3.connect(self.database) as connection:
            self.assertEqual(connection.execute("SELECT value FROM pipeline_state").fetchone()[0], before["watermark"])

    def test_same_timestamp_lower_id_is_not_missed(self):
        run(self.examples / "orders-updated.csv", self.database)
        source = Path(self.temp.name) / "same-time.csv"
        source.write_text((self.examples / "orders-updated.csv").read_text() + "99,2026-11-04,USD,100,confirmed,2026-11-04T12:00:00Z\n")
        self.assertEqual(run(source, self.database)["changed_records"], 1)

    def test_reconciliation_loads_late_record_below_watermark(self):
        run(self.examples / "orders-updated.csv", self.database)
        source = Path(self.temp.name) / "late.csv"
        source.write_text((self.examples / "orders-updated.csv").read_text() + "98,2026-11-01,USD,100,confirmed,2026-11-01T12:00:00Z\n")
        self.assertEqual(run(source, self.database)["changed_records"], 0)
        self.assertEqual(run(source, self.database, reconcile=True)["changed_records"], 1)

    def test_database_failure_rolls_back_writes_and_watermark(self):
        baseline = run(self.examples / "orders.csv", self.database)
        with sqlite3.connect(self.database) as connection:
            connection.execute("CREATE TRIGGER reject_104 BEFORE INSERT ON orders WHEN NEW.order_id = 104 BEGIN SELECT RAISE(ABORT, 'test interruption'); END")
        with self.assertRaises(sqlite3.IntegrityError):
            run(self.examples / "orders-updated.csv", self.database)
        with sqlite3.connect(self.database) as connection:
            self.assertEqual(connection.execute("SELECT amount_cents FROM orders WHERE order_id = 102").fetchone()[0], 80000)
            self.assertEqual(connection.execute("SELECT value FROM pipeline_state").fetchone()[0], baseline["watermark"])


if __name__ == "__main__":
    unittest.main()
