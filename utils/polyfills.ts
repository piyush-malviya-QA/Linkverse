// Polyfills for React Native
import { LogBox } from 'react-native';
import 'react-native-url-polyfill/auto';

// Suppress NativeEventEmitter warnings
LogBox.ignoreLogs([
  'new NativeEventEmitter',
  '`new NativeEventEmitter()` was called with a non-null argument without the required `addListener` method',
  '`new NativeEventEmitter()` was called with a non-null argument without the required `removeListeners` method',
]);

// Polyfill for structuredClone
if (typeof global.structuredClone === 'undefined') {
  global.structuredClone = (obj: any) => {
    return JSON.parse(JSON.stringify(obj));
  };
}