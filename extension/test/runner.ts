import { runDbTests } from './unit-db'
import { runLinkPreviewTests } from './unit-linkpreview'

async function main() {
  const results: boolean[] = []
  results.push(await runDbTests())
  results.push(await runLinkPreviewTests())
  process.exit(results.every(Boolean) ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(1) })
