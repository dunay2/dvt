#!/usr/bin/env node
import { existsSync } from 'node:fs';

const cli = new URL('../dist/cli.js', import.meta.url);

if (existsSync(cli)) {
  await import(cli.href);
} else {
  console.error('Build the traceability CLI with pnpm --filter @dvt/traceability-service build.');
  process.exitCode = 1;
}
