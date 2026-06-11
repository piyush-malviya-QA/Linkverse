import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { N } from '../constants/theme';
import { SettingsRow } from '../components/SettingsRow';
import { registerBackgroundTask, unregisterBackgroundTask } from '../utils/backgroundLinkChecker';
import { cancelAllReminders } from '../utils/notificationScheduler';
import { useResponsiveSize } from '../utils/responsive';
import { useTranslation } from 'react-i18next';
import { LanguagePicker } from '../components/LanguagePicker';

const REMINDER_OPTIONS = [
  { key: 'tomorrow', emoji: '☀️', labelKey: 'tomorrow' as const },
  { key: '1week',   emoji: '📅', labelKey: '1week' as const },
  { key: '1month',  emoji: '🚩', labelKey: '1month' as const },
  { key: 'none',    emoji: '⊘',  labelKey: 'none' as const },
] as const;

export default function Settings() {
  const { insets } = useResponsiveSize();
  const { t } = useTranslation();
  const [languagePickerVisible, setLanguagePickerVisible] = useState(false);

  const [bgChecks, setBgChecks] = useState(true);
  const [resurfaceReminders, setResurfaceReminders] = useState(true);
  const [deadNotif, setDeadNotif] = useState(true);
  const [defaultReminder, setDefaultReminder] = useState('tomorrow');
  const [defaultIgnore, setDefaultIgnore] = useState(false);

  useEffect(() => {
    (async () => {
      setBgChecks((await AsyncStorage.getItem('settings_bg_checks_enabled')) !== 'false');
      setResurfaceReminders((await AsyncStorage.getItem('settings_resurface_reminders_enabled')) !== 'false');
      setDeadNotif((await AsyncStorage.getItem('settings_deadlink_notifications_enabled')) !== 'false');
      const reminder = await AsyncStorage.getItem('settings_default_reminder');
      if (reminder) setDefaultReminder(reminder);
      setDefaultIgnore((await AsyncStorage.getItem('settings_default_ignore_private')) === 'true');
    })();
  }, []);

  const handleBgChecksToggle = async (val: boolean) => {
    setBgChecks(val);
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
    }
  };

  const handleDeadNotifToggle = async (val: boolean) => {
    setDeadNotif(val);
    await AsyncStorage.setItem('settings_deadlink_notifications_enabled', val ? 'true' : 'false');
  };

  const cycleDefaultReminder = async () => {
    const currentIdx = REMINDER_OPTIONS.findIndex(o => o.key === defaultReminder);
    const nextIdx = (currentIdx + 1) % REMINDER_OPTIONS.length;
    const next = REMINDER_OPTIONS[nextIdx];
    setDefaultReminder(next.key);
    await AsyncStorage.setItem('settings_default_reminder', next.key);
  };

  const handleDefaultIgnoreToggle = async (val: boolean) => {
    setDefaultIgnore(val);
    await AsyncStorage.setItem('settings_default_ignore_private', val ? 'true' : 'false');
  };

  const currentReminder = REMINDER_OPTIONS.find(o => o.key === defaultReminder);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="arrow-back" size={22} color={N.inkMuted} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('settings.title')}</Text>
        <View style={styles.closeBtn} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
        <Text style={styles.sectionHeader}>{t('settings.sections.sync') ?? 'Sync'}</Text>
        <SettingsRow
          label="Link a Device"
          description="Sync with Chrome extension via end-to-end encryption"
          value={false}
          onToggle={() => {}}
          type="picker"
          pickerLabel="Set up >"
          onPickerPress={() => router.push('/pairing' as any)}
        />

        <Text style={styles.sectionHeader}>{t('settings.sections.general')}</Text>

        <SettingsRow
          label={t('settings.language')}
          description={t('languagePicker.english')}
          value={false}
          onToggle={() => {}}
          type="picker"
          pickerLabel={`${t('languagePicker.english')} >`}
          onPickerPress={() => setLanguagePickerVisible(true)}
        />

        <Text style={[styles.sectionHeader, { marginTop: 24 }]}>{t('settings.sections.backgroundChecks')}</Text>

        <SettingsRow
          label={t('settings.backgroundLinkChecks.label')}
          description={t('settings.backgroundLinkChecks.description')}
          value={bgChecks}
          onToggle={() => handleBgChecksToggle(!bgChecks)}
        />

        <SettingsRow
          label={t('settings.resurfaceReminders.label')}
          description={t('settings.resurfaceReminders.description')}
          value={resurfaceReminders}
          onToggle={() => handleResurfaceToggle(!resurfaceReminders)}
        />

        <SettingsRow
          label={t('settings.deadLinkNotifications.label')}
          description={t('settings.deadLinkNotifications.description')}
          value={deadNotif}
          onToggle={() => handleDeadNotifToggle(!deadNotif)}
        />

        <Text style={[styles.sectionHeader, { marginTop: 24 }]}>{t('settings.sections.saveDefaults')}</Text>

        <SettingsRow
          label={t('settings.defaultReminder.label')}
          description={t('settings.defaultReminder.description')}
          value={false}
          onToggle={() => {}}
          type="picker"
          pickerLabel={`${currentReminder?.emoji} ${t(`settings.defaultReminder.options.${currentReminder?.labelKey}` as any)}`}
          onPickerPress={cycleDefaultReminder}
        />

        <SettingsRow
          label={t('settings.ignorePrivate.label')}
          description={t('settings.ignorePrivate.description')}
          value={defaultIgnore}
          onToggle={() => handleDefaultIgnoreToggle(!defaultIgnore)}
        />
      </ScrollView>

      <LanguagePicker
        visible={languagePickerVisible}
        onClose={() => setLanguagePickerVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: N.rule,
  },
  closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '600', color: N.ink },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '600',
    color: N.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
  },
});
