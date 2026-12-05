#!/usr/bin/env node
// Installs a local git pre-push hook that runs the privacy scan.
import { writeFileSync, chmodSync, mkdirSync } from 'node:fs';
mkdirSync('.git/hooks', { recursive: true });
const hook = '#!/bin/sh\nnode scripts/privacy-scan.mjs || exit 1\n';
writeFileSync('.git/hooks/pre-push', hook);
chmodSync('.git/hooks/pre-push', 0o755);
console.log('pre-push hook installed');
