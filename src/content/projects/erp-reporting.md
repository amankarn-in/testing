---
title: "ERP reporting and data pipelines"
description: "My work on a Power BI connector and Snowflake pipelines for ERP data."
systems: [Odoo, Power BI, Snowflake, Python]
order: 3
---

## Context and contribution

Operational ERP data needs preparation before it becomes useful for reporting. Records change over time, source applications remain active during extraction, and a partially completed load can leave a misleading picture.

I worked on a Power BI connector and Snowflake data pipelines. This experience connecting business applications with analytics systems led me to explore data engineering in greater depth.

## Design considerations

I focus on how a reporting dataset stays consistent with its source. A pipeline needs a defined extraction boundary, stable record identifiers, and a way to compare the loaded data with the ERP.

The diagram summarizes the conceptual flow for ERP reporting. Power BI and Snowflake represent different reporting destinations in my work.

<div class="mermaid">
flowchart LR
  ERP["Odoo data"] --> Extract["Extract and prepare"]
  Extract --> BI["Power BI connector"]
  Extract --> Warehouse["Snowflake pipeline"]
  Extract --> Checks["Reconcile against source"]
</div>

## Questions that shape the pipeline

- How are changed records identified between loads?
- Can a failed batch be run again safely?
- How are missing records and stale values detected?
- What evidence tells a reporting user that a load completed?

## Continuing development

I am currently studying warehouse modeling, ETL and ELT, orchestration, and data quality in depth. My next published data engineering projects will document working implementations as they are completed.

Read the [data reconciliation strategy](/docs/reconciliation-strategy/) for the comparison and recovery approach.
