import { runDbTests } from './unit-db'

async function main() {
  const results: boolean[] = []

  results.push(await runDbTests())

  const allPassed = results.every(Boolean)
  process.exit(allPassed ? 0 : 1)
}

main().catch((e) => { console.error(e); process.exit(1) })
