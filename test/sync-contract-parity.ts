// The sync contract and its test vectors are copied into the browser
// extension. Two clients running different conflict/dedup rules is how data
// gets lost, so the copies must stay byte-identical.
//
// Usage: npx tsx test/sync-contract-parity.ts [path/to/extension]

import * as fs from 'fs';
import * as path from 'path';

const ext = path.resolve(process.argv[2] ?? path.join(__dirname, '..', '..', 'extension'));
const pairs: [string, string][] = [
  [path.join(__dirname, '..', 'utils', 'sync', 'contract.ts'), path.join(ext, 'src', 'background', 'sync', 'contract.ts')],
  [path.join(__dirname, 'fixtures', 'sync-vectors.json'), path.join(ext, 'src', 'background', 'sync', '__tests__', 'sync-vectors.json')],
];

if (!fs.existsSync(ext)) {
  console.log(`extension checkout not found at ${ext}; skipping parity check`);
  process.exit(0);
}
let drift = false;
for (const [a, b] of pairs) {
  const same = fs.existsSync(b) && fs.readFileSync(a).equals(fs.readFileSync(b));
  console.log(`${same ? '✓' : '✗'} ${path.relative(process.cwd(), b)}`);
  if (!same) drift = true;
}
if (drift) {
  console.log('\nCopy the mobile versions over the extension ones (or the reverse) so both clients share one rule set.');
  process.exit(1);
}
