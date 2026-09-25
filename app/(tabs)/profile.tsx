import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import type { User } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { supabase } from '../../utils/supabase';
import { unregisterPushToken } from '../../utils/pushTokens';
import { useTheme } from '../../hooks/useTheme';
import { setAppTheme, ThemeMode } from '../../hooks/useTheme';
import LargeTitle from '../../components/LargeTitle';
import ProfileCard from '../../components/ProfileCard';
import SettingsCard from '../../components/SettingsCard';
import SettingsRow from '../../components/SettingsRow';
import SettingsDropdown from '../../components/SettingsDropdown';
import { LanguagePicker } from '../../components/LanguagePicker';
import { DefaultCollectionSheet } from '../../components/DefaultCollectionSheet';
import ActiveSessions from '../../components/ActiveSessions';
import SyncStatus from '../../components/SyncStatus';
import ProLockedRow from '../../components/ProLockedRow';
import { registerBackgroundTask, unregisterBackgroundTask } from '../../utils/backgroundLinkChecker';
import { cancelAllReminders, scheduleCatchupForExistingLinks } from '../../utils/notificationScheduler';
import { getLinksWithPendingResurface, getCollectionById } from '../../utils/db';
import { exportAndShare } from '../../utils/exportLinks';
import { DEFAULT_COLLECTION_STORAGE_KEY } from '../../utils/settingsKeys';
import { openGetPro } from '../../utils/paddle';
import { useSubscription, useSyncAccess } from '../../components/SubscriptionProvider';
import { confirmBeforeCheckout, confirmDeleteCloudCopy } from '../../components/SyncConsentGate';
import { enableSync, resetSyncProgress } from '../../utils/sync/syncEngine';
import { confirmDeleteAccount } from '../../utils/deleteAccount';
import { openFeedback } from '../../utils/websiteUrls';

const REMINDER_OPTIONS = [
  { key: 'tomorrow', emoji: '☀️', labelKey: 'tomorrow' as const },
  { key: '1week',   emoji: '📅', labelKey: '1week' as const },
  { key: '1month',  emoji: '🚩', labelKey: '1month' as const },
  { key: 'none',    emoji: '⊘',  labelKey: 'none' as const },
] as const;

export default function ProfileScreen() {
  const T = useTheme();
  const { t } = useTranslation();
  const [languagePickerVisible, setLanguagePickerVisible] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [healthChecks, setHealthChecks] = useState(true);
  const [deadLinkAlerts, setDeadLinkAlerts] = useState(true);
  const [resurfaceReminders, setResurfaceReminders] = useState(true);
  const [crashReporting, setCrashReporting] = useState(true);
  const [defaultReminder, setDefaultReminder] = useState('tomorrow');
  const [defaultIgnore, setDefaultIgnore] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [defaultCollectionId, setDefaultCollectionId] = useState<string | null>(null);
  const [defaultCollectionName, setDefaultCollectionName] = useState<string | undefined>(undefined);
  const [defaultCollectionSheetVisible, setDefaultCollectionSheetVisible] = useState(false);

  useEffect(() => {
    (async () => {
      setHealthChecks((await AsyncStorage.getItem('settings_bg_checks_enabled')) !== 'false');
      setResurfaceReminders((await AsyncStorage.getItem('settings_resurface_reminders_enabled')) !== 'false');
      setDeadLinkAlerts((await AsyncStorage.getItem('settings_deadlink_notifications_enabled')) !== 'false');
      setCrashReporting((await AsyncStorage.getItem('sentry_opt_out')) !== 'true');
      const reminder = await AsyncStorage.getItem('settings_default_reminder');
      if (reminder) setDefaultReminder(reminder);
      setDefaultIgnore((await AsyncStorage.getItem('settings_default_ignore_private')) === 'true');
      const theme = await AsyncStorage.getItem('lv-theme');
      if (theme === 'light' || theme === 'dark') setThemeMode(theme);

      const savedCollectionId = await AsyncStorage.getItem(DEFAULT_COLLECTION_STORAGE_KEY);
      if (savedCollectionId) {
        const collection = await getCollectionById(savedCollectionId).catch(() => null);
        if (collection) {
          setDefaultCollectionId(collection.id);
          setDefaultCollectionName(collection.name);
        } else {
          // Collection was deleted since it was set as default — clear the stale pref.
          await AsyncStorage.removeItem(DEFAULT_COLLECTION_STORAGE_KEY);
        }
      }
    })();
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    await unregisterPushToken();
    // Local scope: revoke only THIS device's session. The default ('global')
    // revokes every device's refresh token, logging the user out everywhere.
    await supabase.auth.signOut({ scope: 'local' });
  };

  // The account is already gone server-side; this only clears local state.
  const handleAccountDeleted = async (userId: string) => {
    await unregisterPushToken();
    await resetSyncProgress(userId).catch(() => {});
    await supabase.auth.signOut({ scope: 'local' });
  };

  const handleHealthChecksToggle = async (val: boolean) => {
    setHealthChecks(val);
    await AsyncStorage.setItem('settings_bg_checks_enabled', val ? 'true' : 'false');
    if (val) {
      await registerBackgroundTask();
    } else {
      await unregisterBackgroundTask();
      await cancelAllReminders();
      await AsyncStorage.setItem('settings_resurface_reminders_enabled', 'false');
      setResurfaceReminders(false);
    }
  };

  const handleResurfaceToggle = async (val: boolean) => {
    setResurfaceReminders(val);
    await AsyncStorage.setItem('settings_resurface_reminders_enabled', val ? 'true' : 'false');
    if (!val) {
      await cancelAllReminders();
    } else {
      const pending = await getLinksWithPendingResurface(new Date().toISOString());
      if (pending.length > 0) {
        await scheduleCatchupForExistingLinks(pending);
      }
    }
  };

  const handleDeadLinkAlertsToggle = async (val: boolean) => {
    setDeadLinkAlerts(val);
    await AsyncStorage.setItem('settings_deadlink_notifications_enabled', val ? 'true' : 'false');
  };

  const handleExportData = async () => {
    try {
      const result = await exportAndShare();
      if (result.savedToDownloads) {
        Alert.alert(t('common.success'), t('profile.exportSavedToDownloads'));
      }
    } catch {
      Alert.alert(t('common.error'), t('errors.failedExport'));
    }
  };

  const handleCrashReportingToggle = async (val: boolean) => {
    setCrashReporting(val);
    await AsyncStorage.setItem('sentry_opt_out', val ? 'false' : 'true');
  };

  const handleDefaultIgnoreToggle = async (val: boolean) => {
    setDefaultIgnore(val);
    await AsyncStorage.setItem('settings_default_ignore_private', val ? 'true' : 'false');
  };

  const THEME_OPTIONS: { key: ThemeMode; emoji: string; labelKey: string }[] = [
    { key: 'light', emoji: '☀️', labelKey: 'light' },
    { key: 'dark', emoji: '🌙', labelKey: 'dark' },
    { key: 'system', emoji: '⚙️', labelKey: 'system' },
  ];

  const handleThemeChange = async (v: string) => {
    const mode = v as ThemeMode;
    setThemeMode(mode);
    await setAppTheme(mode);
  };

  const handleReminderChange = async (v: string) => {
    setDefaultReminder(v);
    await AsyncStorage.setItem('settings_default_reminder', v);
  };

  const { isPro } = useSubscription();
  const access = useSyncAccess();
  const entitled = !!access?.entitled;
  const syncOn = entitled && !!access?.consented;
  const [getProBusy, setGetProBusy] = useState(false);

  const handleGetPro = async () => {
    if (getProBusy) return;
    if (!user) {
      Alert.alert(t('sync.billing.signInRequiredTitle'), t('sync.billing.signInRequired'));
      router.push('/auth' as any);
      return;
    }
    // Pro stores links on our servers: say so before checkout, not after.
    if (!(await confirmBeforeCheckout(t, user.id))) return;
    setGetProBusy(true);
    try {
      const result = await openGetPro();
      if (result.status === 'not-signed-in') {
        Alert.alert(t('sync.billing.signInRequiredTitle'), t('sync.billing.signInRequired'));
      } else if (result.status === 'error') {
        Alert.alert(t('sync.billing.checkoutFailed'), result.message);
      }
    } finally {
      setGetProBusy(false);
    }
  };

  const handleTurnOnSync = () => {
    if (!user) return;
    Alert.alert(t('sync.consentTitle'), `${t('sync.notice')}\n\n${t('sync.consentDetail')}`, [
      { text: t('sync.consentDecline'), style: 'cancel' },
      {
        text: t('sync.consentAccept'),
        onPress: () => {
          enableSync(user.id).catch(() => Alert.alert(t('common.error'), t('sync.consentFailed')));
        },
      },
    ]);
  };

  const handleDefaultCollectionChange = async (id: string | null) => {
    setDefaultCollectionId(id);
    if (id) {
      await AsyncStorage.setItem(DEFAULT_COLLECTION_STORAGE_KEY, id);
      const collection = await getCollectionById(id).catch(() => null);
      setDefaultCollectionName(collection?.name);
    } else {
      await AsyncStorage.removeItem(DEFAULT_COLLECTION_STORAGE_KEY);
      setDefaultCollectionName(undefined);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 0 }}>
        <LargeTitle title={t('profile.title')} />
        {user?.email ? (
          <ProfileCard name={user.email.split('@')[0]} email={user.email} badge={isPro ? t('profile.pro') : undefined} />
        ) : (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => router.push('/auth' as any)}
            style={{
              marginHorizontal: 16,
              marginVertical: 12,
              padding: 16,
              borderRadius: 16,
              backgroundColor: T.surface,
              borderWidth: 1,
              borderColor: T.hairline,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
            }}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: 'rgba(139,92,246,0.18)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="person-circle-outline" size={24} color={T.violetBright} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: T.ink, letterSpacing: -0.2 }}>
                {t('sync.account.title')}
              </Text>
              <Text style={{ fontSize: 13, color: T.ink2, marginTop: 3 }}>
                {t('sync.account.desc')}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={T.ink3} />
          </TouchableOpacity>
        )}

        <SettingsCard title={t('profile.sections.preferences')}>
          <SettingsRow
            icon="language-outline"
            iconBg={'#0EA5E9'}
            iconColor="#fff"
            title={t('settings.language')}
            right="chevron"
            onPress={() => setLanguagePickerVisible(true)}
          />
          <SettingsDropdown
            icon="sunny-outline"
            iconBg={T.violet}
            iconColor="#fff"
            title={t('profile.appearance')}
            description={t('profile.themeOptions.description')}
            data={THEME_OPTIONS.map((o) => ({
              value: o.key,
              label: t(`profile.themeOptions.${o.labelKey}` as any),
              emoji: o.emoji,
            }))}
            value={themeMode}
            onChange={handleThemeChange}
          />
          <SettingsRow
            icon="folder-outline"
            iconBg={T.violetDeep}
            iconColor="#fff"
            title={t('profile.defaultCollection')}
            description={defaultCollectionName ?? t('profile.noDefaultCollection')}
            right="chevron"
            onPress={() => setDefaultCollectionSheetVisible(true)}
          />
        </SettingsCard>

        <SettingsCard title={t('profile.sections.monitoring')}>
          {isPro ? (
            <SettingsRow
              icon="pulse-outline"
              iconBg={T.alive}
              iconColor="#fff"
              title={t('profile.healthChecks')}
              description={t('settings.backgroundLinkChecks.description')}
              right="toggle"
              toggleValue={healthChecks}
              onToggleChange={handleHealthChecksToggle}
            />
          ) : (
            <ProLockedRow icon="pulse-outline" title={t('profile.healthChecks')} description={t('settings.backgroundLinkChecks.description')} />
          )}
          {isPro ? (
            <SettingsRow
              icon="skull-outline"
              iconBg={T.dead}
              iconColor="#fff"
              title={t('profile.deadLinkAlerts')}
              description={t('settings.deadLinkNotifications.description')}
              right="toggle"
              toggleValue={deadLinkAlerts}
              onToggleChange={handleDeadLinkAlertsToggle}
            />
          ) : (
            <ProLockedRow icon="skull-outline" title={t('profile.deadLinkAlerts')} description={t('settings.deadLinkNotifications.description')} />
          )}
          {isPro ? (
            <SettingsRow
              icon="time-outline"
              iconBg={'#0EA5E9'}
              iconColor="#fff"
              title={t('profile.resurfaceReminders')}
              description={t('settings.resurfaceReminders.description')}
              right="toggle"
              toggleValue={resurfaceReminders}
              onToggleChange={handleResurfaceToggle}
            />
          ) : (
            <ProLockedRow icon="time-outline" title={t('profile.resurfaceReminders')} description={t('settings.resurfaceReminders.description')} />
          )}
          <SettingsRow
            icon="shield-outline"
            iconBg={'#6366F1'}
            iconColor="#fff"
            title={t('profile.crashReporting')}
            description={t('profile.crashReportingDescription')}
            right="toggle"
            toggleValue={crashReporting}
            onToggleChange={handleCrashReportingToggle}
          />
        </SettingsCard>

        <SettingsCard title={t('settings.sections.saveDefaults')}>
          <SettingsDropdown
            icon="alarm-outline"
            iconBg={T.warn}
            iconColor="#fff"
            title={t('settings.defaultReminder.label')}
            description={t('settings.defaultReminder.description')}
            data={REMINDER_OPTIONS.map((o) => ({
              value: o.key,
              label: t(`settings.defaultReminder.options.${o.labelKey}` as any),
              emoji: o.emoji,
            }))}
            value={defaultReminder}
            onChange={handleReminderChange}
          />
          <SettingsRow
            icon="eye-off-outline"
            iconBg={T.ink3}
            iconColor="#fff"
            title={t('settings.ignorePrivate.label')}
            description={t('settings.ignorePrivate.description')}
            right="toggle"
            toggleValue={defaultIgnore}
            onToggleChange={handleDefaultIgnoreToggle}
          />
        </SettingsCard>

        <SettingsCard title={t('profile.sections.data')}>
          <SettingsRow icon="download-outline" iconBg={T.ink3} iconColor="#fff" title={t('profile.exportData')} right="chevron" onPress={handleExportData} />
          {isPro ? (
            <SettingsRow icon={"upload-outline" as any} iconBg={'#F97316'} iconColor="#fff" title={t('profile.importData')} right="chevron" onPress={() => router.push('/import')} />
          ) : (
            <ProLockedRow icon={"upload-outline" as any} title={t('profile.importData')} />
          )}
        </SettingsCard>

        <SettingsCard title={t('sync.settings.section')}>
          {syncOn ? (
            <SettingsRow
              icon="cloud-done-outline"
              iconBg={T.alive}
              iconColor="#fff"
              title={t('sync.settings.onTitle')}
              description={t('sync.settings.onDesc')}
            />
          ) : entitled ? (
            <SettingsRow
              icon="cloud-offline-outline"
              iconBg={T.warn}
              iconColor="#fff"
              title={t('sync.settings.offProTitle')}
              description={t('sync.settings.offProDesc')}
              right="chevron"
              onPress={handleTurnOnSync}
            />
          ) : (
            <SettingsRow
              icon="phone-portrait-outline"
              iconBg={T.ink3}
              iconColor="#fff"
              title={t('sync.settings.freeTitle')}
              description={t('sync.settings.freeDesc')}
            />
          )}
          {user && access?.hasCloudData && (
            <SettingsRow
              icon="trash-outline"
              iconBg={T.dead}
              iconColor="#fff"
              title={t('sync.settings.deleteCloud')}
              description={t('sync.settings.deleteCloudDesc')}
              right="chevron"
              onPress={() => confirmDeleteCloudCopy(t, user.id)}
            />
          )}
        </SettingsCard>

        <SettingsCard title={t('profile.sections.feedback')}>
          <SettingsRow
            icon="bulb-outline"
            iconBg={'#F59E0B'}
            iconColor="#fff"
            title={t('profile.feedback.requestFeature')}
            description={t('profile.feedback.requestFeatureDesc')}
            right="chevron"
            onPress={() => openFeedback('feature')}
          />
          <SettingsRow
            icon="sparkles-outline"
            iconBg={T.violetBright}
            iconColor="#fff"
            title={t('profile.feedback.shareIdea')}
            description={t('profile.feedback.shareIdeaDesc')}
            right="chevron"
            onPress={() => openFeedback('idea')}
          />
          <SettingsRow
            icon="alert-circle-outline"
            iconBg={T.dead}
            iconColor="#fff"
            title={t('profile.feedback.reportProblem')}
            description={t('profile.feedback.reportProblemDesc')}
            right="chevron"
            onPress={() => openFeedback('complaint')}
          />
        </SettingsCard>

        <SettingsCard title={t('sync.billing.section')}>
          {isPro ? (
            <SettingsRow
              icon="checkmark-circle-outline"
              iconBg={T.violetBright}
              iconColor="#fff"
              title={t('sync.billing.proTitle')}
              description={t('sync.billing.proActive')}
            />
          ) : (
            <SettingsRow
              icon="rocket-outline"
              iconBg={T.violetBright}
              iconColor="#fff"
              title={getProBusy ? t('sync.billing.opening') : t('sync.billing.getPro')}
              description={t('sync.billing.getProDesc')}
              right="chevron"
              onPress={handleGetPro}
            />
          )}
        </SettingsCard>

        {/* Device list and sync status only mean something when syncing (Pro). */}
        {user && entitled && <ActiveSessions />}
        {user && entitled && <SyncStatus />}

        {user && (
          <View style={{ alignItems: 'center', paddingVertical: 16 }}>
            <TouchableOpacity activeOpacity={0.7} onPress={handleSignOut}>
              <Text style={{ fontSize: 15, fontWeight: '500', color: T.dead }}>
                {t('profile.signOut')}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {user && (
          <SettingsCard title={t('profile.sections.dangerZone')}>
            <SettingsRow
              icon="trash-outline"
              iconBg={T.dead}
              iconColor="#fff"
              title={t('profile.deleteAccount.rowTitle')}
              description={t('profile.deleteAccount.rowDesc')}
              right="chevron"
              onPress={() => confirmDeleteAccount(t, isPro, () => handleAccountDeleted(user.id))}
            />
          </SettingsCard>
        )}

        <View style={{ alignItems: 'center', paddingBottom: 24 }}>
          <Text style={{ fontSize: 12, color: T.ink3 }}>
            {t('profile.appName')} v{Application.nativeApplicationVersion ?? '—'}
          </Text>
        </View>
      </ScrollView>

      <LanguagePicker
        visible={languagePickerVisible}
        onClose={() => setLanguagePickerVisible(false)}
      />

      <DefaultCollectionSheet
        visible={defaultCollectionSheetVisible}
        onClose={() => setDefaultCollectionSheetVisible(false)}
        selectedId={defaultCollectionId}
        onSelect={handleDefaultCollectionChange}
      />
    </SafeAreaView>
  );
}
