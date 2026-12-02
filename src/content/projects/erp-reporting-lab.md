---
title: "Incremental ERP reporting lab"
description: "A runnable Python and SQLite pipeline with synthetic orders, repeatable loads, and transactional recovery."
systems: [Python, SQL, SQLite, ETL]
order: 5
kind: "Engineering lab"
artifact: "/downloads/erp-reporting-lab.zip"
---

## The problem

A reporting load can receive the same order more than once, fail halfway through a batch, or discover a late update below its saved extraction timestamp. This lab makes those cases reproducible with a small synthetic dataset.

## Implementation

The source is a CSV snapshot representing an ERP extraction. Python validates all rows before opening the SQLite destination. The reporting table uses the source order ID as its primary key. Amounts are stored in integer minor units and aggregated separately by currency.

<div class="mermaid">
flowchart LR
  accTitle: Incremental ERP reporting pipeline
  accDescr: Synthetic orders are validated and loaded with a watermark in one transaction, then queried by month and currency.
  Source["Synthetic ERP snapshot"] --> Validate["Validate complete batch"]
  Validate --> Load["Upsert orders and watermark"]
  Load --> Report["Monthly reporting query"]
</div>

## Incremental loading

The pipeline reads records at or above the previous timestamp watermark. Re-reading the boundary handles multiple records with the same update time. An upsert changes an existing row only when its source values change, so rerunning the same snapshot produces zero changed records.

## Recovery behavior

Rows and the watermark commit in the same SQLite transaction. A failure during the load rolls back both. A full reconciliation run reprocesses older source records that an incremental run would skip.

## Verified behavior

The included tests check repeat loads, updates, separate currency totals, invalid source data, equal timestamps, late records, and a deliberately interrupted database write. The example update produces two confirmed INR orders totaling 210000 minor units and one USD order totaling 6000 minor units.

## Scope

This lab uses synthetic data and a local SQLite warehouse. Source authentication, extraction pagination, cloud warehouse loading, and hard-delete tracking are future extensions. The implementation and fixtures are available as a download above.

Read the [run guide](/docs/erp-reporting-lab/) for commands and expected behavior.
