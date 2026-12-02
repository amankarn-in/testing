import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

mkdirSync('public/downloads', { recursive: true });
execFileSync('python3', ['-m', 'zipfile', '-c', 'public/downloads/erp-reporting-lab.zip',
  'examples/erp-pipeline/pipeline.py', 'examples/erp-pipeline/orders.csv',
  'examples/erp-pipeline/orders-updated.csv', 'examples/erp-pipeline/test_pipeline.py',
  'examples/erp-pipeline/README.md'], { stdio: 'inherit' });
