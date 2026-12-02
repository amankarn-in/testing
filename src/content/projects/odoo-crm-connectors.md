---
title: "Odoo and CRM connectors"
description: "My work connecting Odoo with HubSpot, Zoho, Pipedrive, and vtiger."
systems: [Odoo, HubSpot, Zoho, Pipedrive, vtiger]
order: 1
---

## Context and contribution

CRM and ERP applications often hold different parts of the same customer relationship. A connector needs to move changes between them while respecting the meaning of each record.

I worked on multi-CRM connectors for Odoo, including HubSpot, Zoho, Pipedrive, and vtiger. This work sits alongside my Odoo customization and integration experience at Webkul.

## Design considerations

I start with field ownership: which application is allowed to change a value, and when should a change propagate? External identifiers and record mappings make that decision explicit. A repeated notification should resolve to the same record rather than create another one.

The following diagram illustrates the integration pattern I use to explain this work.

<div class="mermaid">
flowchart LR
  CRM["CRM application"] --> Event["Webhook or API event"]
  Event --> Queue["Validate and queue"]
  Queue --> Mapping["Resolve record mapping"]
  Mapping --> Odoo["Odoo"]
</div>

## Reliability questions

- Can an event be replayed without creating a duplicate?
- What happens when both applications update the same field?
- How does an operator identify and retry a failed record?
- How are changes found when a notification never arrives?

These questions guide my approach to queue processing, idempotency, and reconciliation. They also define what needs to be tested before a connector is handed over.

## Related implementation notes

Read the [webhook reliability playbook](/blog/odoo-webhook-reliability-playbook/) for the operational checks I apply to webhook processing.
