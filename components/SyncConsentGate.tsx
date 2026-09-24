// The two sync decisions the user has to make, shown as blocking dialogs:
//
//  1. Pro but no storage consent yet → "Turn on sync?" with the storage
//     notice. Nothing is uploaded until they accept. If they already accepted
//     the same notice right before opening checkout on this device, that
//     counts and sync turns on without asking twice.
//  2. Not syncing (Free, or Pro lapsed) but the account still has data on our
//     servers → sync is off, the local copy stays; offer to delete the server
//     copy (downloading anything newer to this device first).
//
// Also exports the confirmation used before opening checkout and before
// deleting the server copy from Settings. Renders nothing otherwise.

import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useTheme } from '../hooks/useTheme';
import { Button } from './Button';
import { useSyncAccess } from './SubscriptionProvider';
import { hasPreCheckoutConsent, rememberPreCheckoutConsent } from '../utils/sync/syncAccess';
import { downloadAndDeleteCloudCopy, enableSync } from '../utils/sync/syncEngine';

const cloudPromptDismissedKey = (userId: string) => `lv-cloud-copy-prompt-dismissed-${userId}`;

/** Show the storage notice before checkout. Resolves true if the user chose
 * to continue; that choice is remembered as consent for the coming upgrade. */
export function confirmBeforeCheckout(t: TFunction, userId: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      t('sync.preCheckoutTitle'),
      `${t('sync.notice')}\n\n${t('sync.consentDetail')}`,
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        {
          text: t('sync.preCheckoutContinue'),
          onPress: () => {
            rememberPreCheckoutConsent(userId).catch(() => {});
            resolve(true);
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Confirm, then download + delete the server copy. */
export function confirmDeleteCloudCopy(t: TFunction, userId: string, onDone?: () => void): void {
  Alert.alert(t('sync.confirmDeleteTitle'), t('sync.confirmDeleteBody'), [
    { text: t('common.cancel'), style: 'cancel' },
    {
      text: t('sync.cloudCopyDelete'),
      style: 'destructive',
      onPress: () => {
        downloadAndDeleteCloudCopy(userId)
          .then(() => Alert.alert(t('sync.cloudCopyDelete'), t('sync.cloudCopyDeleted')))
          .catch(() => Alert.alert(t('common.error'), t('sync.cloudCopyDeleteFailed')))
          .finally(() => onDone?.());
      },
    },
  ]);
}

export default function SyncConsentGate() {
  const T = useTheme();
  const { t } = useTranslation();
  const access = useSyncAccess();
  const [busy, setBusy] = useState(false);
  // "Not now" on the consent dialog lasts for this app session; Settings can
  // still turn sync on.
  const [consentDismissedFor, setConsentDismissedFor] = useState<string | null>(null);
  const [cloudPromptDismissed, setCloudPromptDismissed] = useState<boolean | null>(null);
  const autoConsentTried = useRef<string | null>(null);
  // Hold the dialog until the pre-checkout check is done, so it doesn't flash.
  const [preAckCheckedFor, setPreAckCheckedFor] = useState<string | null>(null);

  const userId = access?.userId ?? null;
  const needsConsent = !!access && access.entitled && !access.consented;
  const hasOrphanedCloudCopy = !!access && !access.entitled && access.hasCloudData;

  useEffect(() => {
    if (!userId) return;
    AsyncStorage.getItem(cloudPromptDismissedKey(userId))
      .then((v) => setCloudPromptDismissed(v === '1'))
      .catch(() => setCloudPromptDismissed(false));
  }, [userId]);

  // Consent given right before checkout on this device: apply it.
  useEffect(() => {
    if (!needsConsent || !userId || autoConsentTried.current === userId) return;
    autoConsentTried.current = userId;
    hasPreCheckoutConsent(userId)
      .then((ok) => (ok ? enableSync(userId) : null))
      .catch(() => {})
      .finally(() => setPreAckCheckedFor(userId));
  }, [needsConsent, userId]);

  const accept = async () => {
    if (!userId) return;
    setBusy(true);
    try {
      await enableSync(userId);
    } catch {
      Alert.alert(t('common.error'), t('sync.consentFailed'));
    } finally {
      setBusy(false);
    }
  };

  const keepCloudCopy = () => {
    if (!userId) return;
    setCloudPromptDismissed(true);
    AsyncStorage.setItem(cloudPromptDismissedKey(userId), '1').catch(() => {});
  };

  const showConsent = needsConsent && preAckCheckedFor === userId && consentDismissedFor !== userId;
  const showCloud = !showConsent && hasOrphanedCloudCopy && cloudPromptDismissed === false;
  if (!userId || (!showConsent && !showCloud)) return null;

  const title = showConsent ? t('sync.consentTitle') : t('sync.cloudCopyTitle');
  const body = showConsent ? `${t('sync.notice')}\n\n${t('sync.consentDetail')}` : t('sync.cloudCopyBody');

  return (
    <Modal transparent animationType="fade" visible statusBarTranslucent onRequestClose={() => {}}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 }}>
        <View
          accessibilityRole="alert"
          style={{ backgroundColor: T.surface, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: T.hairline }}
        >
          <Text style={{ fontSize: 20, fontWeight: '800', color: T.ink, letterSpacing: -0.3, marginBottom: 10 }}>
            {title}
          </Text>
          <Text style={{ fontSize: 15, color: T.ink2, lineHeight: 22, marginBottom: 20 }}>{body}</Text>
          {showConsent ? (
            <View style={{ gap: 10 }}>
              <Button label={t('sync.consentAccept')} loading={busy} onPress={accept} />
              <Button
                label={t('sync.consentDecline')}
                variant="tertiary"
                disabled={busy}
                onPress={() => setConsentDismissedFor(userId)}
              />
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <Button
                label={t('sync.cloudCopyDelete')}
                disabled={busy}
                onPress={() => {
                  keepCloudCopy();
                  confirmDeleteCloudCopy(t, userId);
                }}
              />
              <Button label={t('sync.cloudCopyKeep')} variant="tertiary" onPress={keepCloudCopy} />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
