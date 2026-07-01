// Shared AsyncStorage keys for user preferences that are read/written from
// more than one screen (profile settings + the add-link / quicksave flows).

/** Collection id (string) that new links should be filed into by default.
 * Absent/empty means "no default" — links fall back to no collection. */
export const DEFAULT_COLLECTION_STORAGE_KEY = 'settings_default_collection_id';
