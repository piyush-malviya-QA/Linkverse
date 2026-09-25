import { Alert } from 'react-native';
import type { TFunction } from 'i18next';
import { supabase } from './supabase';

export type DeleteAccountResult =
  | { status: 'deleted'; warnings: string[] }
  | { status: 'not-signed-in' }
  | { status: 'error'; message: string };

export async function requestAccountDeletion(): Promise<DeleteAccountResult> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { status: 'not-signed-in' };

  try {
    const { data, error } = await supabase.functions.invoke<{ ok: boolean; warnings?: string[] }>('delete-account', {
      method: 'POST',
    });
    if (error) return { status: 'error', message: error.message };
    return { status: 'deleted', warnings: data?.warnings ?? [] };
  } catch (err) {
    return { status: 'error', message: err instanceof Error ? err.message : String(err) };
  }
}

/** Two confirmations, then delete. Stays signed in on failure so a network blip can't strand the user. */
export function confirmDeleteAccount(t: TFunction, isPro: boolean, onDeleted: () => Promise<void>): void {
  const runDeletion = async () => {
    const result = await requestAccountDeletion();
    if (result.status === 'deleted') {
      await onDeleted();
      Alert.alert(t('profile.deleteAccount.doneTitle'), t('profile.deleteAccount.doneBody'));
    } else {
      Alert.alert(t('common.error'), t('profile.deleteAccount.failed'));
    }
  };

  Alert.alert(
    t('profile.deleteAccount.confirmTitle'),
    t(isPro ? 'profile.deleteAccount.confirmBodyPro' : 'profile.deleteAccount.confirmBody'),
    [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteAccount.continue'),
        onPress: () =>
          Alert.alert(t('profile.deleteAccount.finalTitle'), t('profile.deleteAccount.finalBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('profile.deleteAccount.confirmButton'), style: 'destructive', onPress: runDeletion },
          ]),
      },
    ],
  );
}
