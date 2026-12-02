---
title: "Run the ERP reporting lab"
description: "Load synthetic ERP snapshots into SQLite and verify safe reruns, incremental updates, and reconciliation."
pubDate: 2026-12-03
category: "Data Engineering"
tags: [Python, SQL, ETL, Reconciliation]
draft: false
featured: true
---

The [ERP reporting lab](/projects/erp-reporting-lab/) runs locally with Python 3.10 or later and its standard library. [Download the source and fixtures](/downloads/erp-reporting-lab.zip), extract them, and open the folder containing `pipeline.py`.

## First load

```sh
python3 pipeline.py --source orders.csv --database warehouse.sqlite
```

The destination contains three source orders. Two confirmed INR orders contribute 200000 minor units to the reporting result. The cancelled USD order is excluded.

## Repeat the load

```sh
python3 pipeline.py --source orders.csv --database warehouse.sqlite
```

`changed_records` is zero. The pipeline rechecks the watermark boundary but the destination stays the same.

## Apply an updated snapshot

```sh
python3 pipeline.py --source orders-updated.csv --database warehouse.sqlite
```

The updated snapshot changes one amount and adds one order. The output reports two changed records, INR revenue of 210000 minor units, and USD revenue of 6000 minor units. Currencies are never summed together.

## Reconcile late data

```sh
python3 pipeline.py --source orders-updated.csv --database warehouse.sqlite --reconcile
```

Reconciliation reads all source records, including updates below the watermark. The lab expects cancellations as records in the snapshot and does not infer hard deletes from missing rows.

## Verify recovery

```sh
python3 -m unittest discover -v
```

The tests include a database trigger that deliberately interrupts a write. Both earlier writes in that batch and the watermark roll back. Fixing the failure and rerunning therefore uses the previous successful state.
