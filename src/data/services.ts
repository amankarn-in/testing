export const services = [
  {
    slug: 'odoo',
    title: 'Odoo development',
    description: 'Modules, setup, customization, migration, and ongoing support for Odoo.',
    introduction: 'I help teams adapt Odoo to their business processes, from setting up an instance to extending modules and planning upgrades.',
    requests: [
      'Develop a custom module or extend an existing one.',
      'Configure Odoo and prepare an instance for deployment.',
      'Customize workflows, views, reports, and access permissions.',
      'Assess a version upgrade, migrate modules, or move existing data.',
      'Investigate errors and maintain an existing implementation.'
    ],
    deliverables: [
      'An agreed scope covering the Odoo version, affected modules, and business rules.',
      'Module changes with checks for the affected workflows.',
      'Deployment or migration instructions, including backup and rollback steps where needed.',
      'Handover notes explaining configuration and maintenance.'
    ],
    questions: 'Tell me your Odoo version, hosting setup, installed modules, and the workflow you want to change.',
    related: 'opencart-odoo',
    relatedTitle: 'OpenCart and Odoo integration'
  },
  {
    slug: 'integrations',
    title: 'APIs and system integrations',
    description: 'Connect Odoo with CRM, commerce, reporting, and external applications.',
    introduction: 'I work on connectors that move records between applications and recover when a request fails or data falls out of sync.',
    requests: [
      'Connect an ERP with a CRM or commerce application.',
      'Build webhook ingestion and background synchronization.',
      'Add record mapping, duplicate handling, and controlled retries.',
      'Connect ERP data to reporting or analytics systems.',
      'Investigate missing records, duplicate writes, or synchronization drift.'
    ],
    deliverables: [
      'A data mapping and clear ownership rules for shared records.',
      'Connector code with authentication and error handling.',
      'Checks for repeated events, failed requests, and partial updates.',
      'Operational notes for reviewing failures and reconciling records.'
    ],
    questions: 'Share the applications involved, available API documentation, records to synchronize, and expected update frequency.',
    related: 'odoo-crm-connectors',
    relatedTitle: 'Odoo and CRM connectors'
  },
  {
    slug: 'python-backend',
    title: 'Python backend development',
    description: 'Django applications, FastAPI services, database work, and automation.',
    introduction: 'I have developed projects with Django, FastAPI, and Python. I take on backend work for business applications, APIs, and automated workflows.',
    requests: [
      'Develop or extend a Django application.',
      'Build FastAPI endpoints for a service or integration.',
      'Design REST APIs, validation, and access controls.',
      'Work with PostgreSQL data models and queries.',
      'Automate repetitive tasks or move slow work into background jobs.'
    ],
    deliverables: [
      'An agreed API or application scope with expected behavior.',
      'Readable Python code and checks for core application flows.',
      'Database migration and environment configuration instructions.',
      'API documentation and a deployment handover.'
    ],
    questions: 'Describe the application, current codebase, database, hosting environment, and features you need.',
    related: 'django-bookstore',
    relatedTitle: 'BookStore with Django and REST APIs'
  }
];
