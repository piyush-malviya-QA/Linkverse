import { requireNativeModule } from 'expo-modules-core';

interface ShareModuleType {
  getSharedUrl(): Promise<string | null>;
  finishShare(): Promise<void>;
}

const ShareModule = requireNativeModule<ShareModuleType>('ShareModule');

export default ShareModule;
