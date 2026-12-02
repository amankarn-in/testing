# ERP reporting lab

A runnable example with synthetic order data, Python's standard library, and SQLite.
Requires Python 3.10 or later. This is a local engineering lab.

```sh
python3 pipeline.py --source orders.csv --database warehouse.sqlite
python3 pipeline.py --source orders.csv --database warehouse.sqlite
python3 pipeline.py --source orders-updated.csv --database warehouse.sqlite
python3 -m unittest discover -v
```

The second run changes zero records. The update run changes two records and reports
210000 INR minor units and 6000 USD minor units separately. Cancelled orders are excluded.
Amounts use integer minor units, avoiding floating-point rounding.

CSV snapshots stand in for an ERP extraction. Records at or above the saved
timestamp watermark are reprocessed. Upserts by order ID make overlap safe and
avoid missing a new record at the same timestamp. State and rows commit in one
SQLite transaction. A validation or write failure does not advance the watermark.

For a late record older than the watermark, re-read the full snapshot:

```sh
python3 pipeline.py --source orders-updated.csv --database warehouse.sqlite --reconcile
```

The lab does not model hard deletes. Represent cancellations in the snapshot.
A real connector also needs authenticated extraction, pagination, source-specific
deletion tracking, monitored scheduling, and a defined late-arrival window.

The tests verify repeated loads, changed records, currency separation, invalid
batches, equal timestamps, late records, and rollback during a write failure.
