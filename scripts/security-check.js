#!/usr/bin/env node
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

let failures = 0;

function fail(msg) {
  console.error('FAIL:', msg);
  failures++;
}

function grep(pattern, files, label) {
  try {
    const result = execSync(`grep -rn "${pattern}" ${files} 2>/dev/null || true`, { encoding: 'utf8' });
  } catch {}
}

const ROOT = path.resolve(__dirname, '..');

const consoleLogResult = execSync(
  `grep -rn "console\\.log" --include="*.ts" --include="*.tsx" ${ROOT}/app/ ${ROOT}/utils/ ` +
  `2>/dev/null | grep -v node_modules | grep -v logger.ts | grep -v "__DEV__" || true`,
  { encoding: 'utf8' }
).trim();
if (consoleLogResult) {
  fail('console.log found outside __DEV__ guards / logger.ts:\n' + consoleLogResult);
}

const rawFetchResult = execSync(
  `grep -rn "[^.]fetch(" --include="*.ts" --include="*.tsx" ${ROOT}/app/ ${ROOT}/utils/ ` +
  `2>/dev/null | grep -v node_modules | grep -v browserFetch.ts | grep -v fetchUtils.ts | grep -v "nodeFetchAdapter" || true`,
  { encoding: 'utf8' }
).trim();
if (rawFetchResult) {
  fail('Raw fetch() found outside utils/browserFetch.ts:\n' + rawFetchResult);
}

const sensitiveStorageResult = execSync(
  `grep -rn "AsyncStorage\\.setItem" --include="*.ts" --include="*.tsx" ${ROOT}/app/ ${ROOT}/utils/ ` +
  `2>/dev/null | grep -v node_modules | grep -E "sb-|push_token|session|refresh|access" || true`,
  { encoding: 'utf8' }
).trim();
if (sensitiveStorageResult) {
  fail('AsyncStorage.setItem with sensitive key found:\n' + sensitiveStorageResult);
}

const serviceRoleResult = execSync(
  `grep -rn "service_role" --include="*.ts" --include="*.tsx" ${ROOT}/app/ ${ROOT}/utils/ ${ROOT}/modules/ ` +
  `2>/dev/null | grep -v node_modules || true`,
  { encoding: 'utf8' }
).trim();
if (serviceRoleResult) {
  fail('service_role key found in client-shipped file:\n' + serviceRoleResult);
}

if (failures === 0) {
  console.log('security:check passed — no issues found.');
  process.exit(0);
} else {
  console.error(`\nsecurity:check failed with ${failures} issue(s).`);
  process.exit(1);
}
