import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLinks, getCollections } from './db';
import { Link, Collection } from '../interfaces/interfaces';
import i18n from '../locales';

export interface LinkverseExportV1 {
  schemaVersion: 1;
  exportedAt: string;
  app: 'linkverse';
  links: Link[];
  collections: Collection[];
}

export async function buildExportPayload(): Promise<LinkverseExportV1> {
  const [links, collections] = await Promise.all([getLinks(), getCollections()]);
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'linkverse',
    links,
    collections,
  };
}

// Android's Storage Access Framework is the only way to write directly into
// the public Downloads folder under scoped storage. The directory grant is
// persisted so the user only has to confirm it once, not on every export.
const DOWNLOAD_DIR_URI_KEY = 'export_download_dir_uri';

async function getOrRequestDownloadDirectoryUri(): Promise<string | null> {
  const { StorageAccessFramework } = FileSystem;
  const cached = await AsyncStorage.getItem(DOWNLOAD_DIR_URI_KEY);
  if (cached) {
    try {
      await StorageAccessFramework.readDirectoryAsync(cached);
      return cached;
    } catch {
      await AsyncStorage.removeItem(DOWNLOAD_DIR_URI_KEY);
    }
  }

  const initialUri = StorageAccessFramework.getUriForDirectoryInRoot('Download');
  const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync(initialUri);
  if (!permissions.granted) return null;

  await AsyncStorage.setItem(DOWNLOAD_DIR_URI_KEY, permissions.directoryUri);
  return permissions.directoryUri;
}

export interface ExportResult {
  savedToDownloads: boolean;
}

export async function exportAndShare(): Promise<ExportResult> {
  const payload = await buildExportPayload();
  const json = JSON.stringify(payload, null, 2);
  const fileName = `linkverse-export-${Date.now()}.json`;

  if (Platform.OS === 'android') {
    const dirUri = await getOrRequestDownloadDirectoryUri();
    if (dirUri) {
      const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(dirUri, fileName, 'application/json');
      await FileSystem.writeAsStringAsync(fileUri, json);
      return { savedToDownloads: true };
    }
  }

  // iOS (no writable "Downloads" equivalent), or the user denied the Android
  // directory permission -- fall back to the share sheet.
  const cacheUri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(cacheUri, json);

  const available = await Sharing.isAvailableAsync();
  if (available) {
    await Sharing.shareAsync(cacheUri, {
      mimeType: 'application/json',
      dialogTitle: i18n.t('profile.exportData'),
    });
  }
  return { savedToDownloads: false };
}
