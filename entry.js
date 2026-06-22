// Eagerly register the share-flow entry component at bundle load time.
// expo-router lazy-loads route files (including app/_layout.tsx), so on a
// cold start where ShareDialogActivity boots the JS bundle without
// MainActivity ever mounting the router tree, the side-effect import inside
// _layout.tsx never runs and quicksaveEntry would be missing from
// AppRegistry. Importing it here guarantees the registration always happens.
// Polyfills (incl. global.crypto) must load before anything that uses them.
import './utils/polyfills';
import './app/quicksaveEntry';
import 'expo-router/entry';
