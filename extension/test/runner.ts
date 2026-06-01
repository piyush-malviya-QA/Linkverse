import { runDbTests } from './unit-db'
import { runLinkPreviewTests } from './unit-linkpreview'
import { runDnrPolicyTests } from './unit-dnr-policy'

async function main() {
  const results: boolean[] = []
  results.push(await runDbTests())
  results.push(await runLinkPreviewTests())
  results.push(await runDnrPolicyTests())
  process.exit(results.every(Boolean) ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(1) })
