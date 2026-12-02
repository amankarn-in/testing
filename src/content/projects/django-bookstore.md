---
title: "BookStore with Django and REST APIs"
description: "A personal Python project combining Django template views with a Django REST Framework API for a book catalogue, cart, and orders."
systems: [Python, Django, Django REST Framework]
order: 4
kind: "Personal project"
---

## Project context

BookStore explores a commerce application with both a browser interface and a REST API. The public source includes catalogue browsing, author and category records, cart items, and order-item endpoints.

The [repository](https://github.com/amnkrn/BookStore) provides the implementation behind this write-up.

## Application structure

The application has two main areas. The `api` app exposes Django REST Framework views and serializers. The `bstore` app handles browser views and templates. Browser views request JSON from the API and use the returned records to render pages.

<div class="mermaid">
flowchart LR
  accTitle: BookStore application structure
  accDescr: Browser requests reach Django template views, which fetch JSON from REST API endpoints backed by Django models.
  Browser["Browser"] --> Views["Django template views"]
  Views --> API["Django REST Framework"]
  API --> Models["Django models"]
  Views --> Templates["Rendered catalogue pages"]
</div>

## Backend examples

The [API routes](https://github.com/amnkrn/BookStore/blob/HEAD/api/urls.py) expose list and detail endpoints for books, authors, and categories, alongside cart and order-item routes. They also expose Swagger and ReDoc views for inspecting the API.

The [API views](https://github.com/amnkrn/BookStore/blob/HEAD/api/views.py) use generic views, serializers, search filters, and authentication checks. These are inspectable examples of how the application organizes its backend.

## Browser integration

The [template views](https://github.com/amnkrn/BookStore/blob/HEAD/bstore/views.py) retrieve catalogue data through authenticated HTTP requests, apply catalogue filters, and paginate records before rendering the page. The same file includes signup, login, and logout flows.

Using an HTTP boundary between the template views and API makes the response contract explicit. It also introduces an additional request that needs configuration, timeouts, and failure handling when preparing an application for deployment.

## What this project demonstrates

The repository shows a Django application split into API and browser concerns, with a shared catalogue domain and related commerce records. It complements my Odoo integration work with an example of a Python application outside the ERP framework.

For the checks I use when discussing a backend handover, see the [Python backend checklist](/docs/python-backend-handover/).
