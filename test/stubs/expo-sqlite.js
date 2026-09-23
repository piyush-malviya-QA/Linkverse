// The corpus harness never touches the DB; these are inert so that importing
// utils/db.ts transitively does not explode.
function makeDb() {
  let rowId = 1;
  return {
    execAsync: async () => {},
    runAsync: async () => ({ changes: 0, lastInsertRowId: rowId++ }),
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    withTransactionAsync: async (cb) => { await cb(); },
    closeAsync: async () => {},
  };
}
module.exports = { openDatabaseAsync: async () => makeDb(), deleteDatabaseAsync: async () => {} };
