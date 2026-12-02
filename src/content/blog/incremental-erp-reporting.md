---
title: "Safe reruns for an incremental ERP reporting load"
description: "How the local reporting lab handles overlapping timestamps, changed records, and a failed batch."
pubDate: 2026-12-03
tags: [Python, ETL, Idempotency, Retries]
draft: false
featured: true
---

An incremental load needs to answer two questions: where should the next extraction start, and what happens if the previous load stopped halfway through?

The [ERP reporting lab](/projects/erp-reporting-lab/) makes both questions testable with synthetic order snapshots, Python, and SQLite.

## Start at the watermark boundary

A timestamp watermark records the latest source update included in a successful load. Filtering with a strict greater-than comparison can miss another record that arrives with the same timestamp.

The lab reprocesses records at or above the boundary. Its destination table uses the source order ID as a primary key, so the same record can be loaded again safely. An unchanged record leaves the stored values intact.

## Commit data and progress together

Advancing a watermark before the data commits can skip records after a failure. Committing data first and saving progress separately also creates a gap between the two operations.

The lab writes the order changes and watermark inside one database transaction. A database error rolls back both. The next run therefore starts from the last successful state.

## Keep a reconciliation path

An older update can arrive below the watermark. The lab provides a reconciliation mode that reprocesses every record in the source snapshot.

```sh
python3 pipeline.py --source orders-updated.csv --database warehouse.sqlite --reconcile
```

This covers late records represented in the snapshot. Hard deletes need an explicit source signal or a separate deletion comparison; the lab models cancellations as a record status.

## Verify the failure case

One included test installs a database trigger that rejects a new order midway through an update batch. The test checks that an earlier update from that batch is rolled back and the previous watermark is retained.

Other tests cover repeated loads, equal timestamps, late records, invalid data, and reporting totals separated by currency.

The [run guide](/docs/erp-reporting-lab/) includes the source download, commands, and expected output.
