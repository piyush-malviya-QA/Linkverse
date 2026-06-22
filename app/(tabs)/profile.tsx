import { useEffect, useState } from 'react';
import { ScrollView, Text, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../../hooks/useTheme';
import { setAppTheme, ThemeMode } from '../../hooks/useTheme';
import LargeTitle from '../../components/LargeTitle';
import ProfileCard from '../../components/ProfileCard';
import SettingsCard from '../../components/SettingsCard';
import SettingsRow from '../../components/SettingsRow';
import { LanguagePicker } from '../../components/LanguagePicker';
import { registerBackgroundTask, unregisterBackgroundTask } from '../../utils/backgroundLinkChecker';
import { cancelAllReminders } from '../../utils/notificationScheduler';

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

  const [healthChecks, setHealthChecks] = useState(true);
  const [deadLinkAlerts, setDeadLinkAlerts] = useState(true);
  const [resurfaceReminders, setResurfaceReminders] = useState(true);
  const [defaultReminder, setDefaultReminder] = useState('tomorrow');
  const [defaultIgnore, setDefaultIgnore] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');

  useEffect(() => {
    (async () => {
      setHealthChecks((await AsyncStorage.getItem('settings_bg_checks_enabled')) !== 'false');
      setResurfaceReminders((await AsyncStorage.getItem('settings_resurface_reminders_enabled')) !== 'false');
      setDeadLinkAlerts((await AsyncStorage.getItem('settings_deadlink_notifications_enabled')) !== 'false');
      const reminder = await AsyncStorage.getItem('settings_default_reminder');
      if (reminder) setDefaultReminder(reminder);
      setDefaultIgnore((await AsyncStorage.getItem('settings_default_ignore_private')) === 'true');
      const theme = await AsyncStorage.getItem('lv-theme');
      if (theme === 'light' || theme === 'dark') setThemeMode(theme);
    })();
  }, []);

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
    }
  };

  const handleDeadLinkAlertsToggle = async (val: boolean) => {
    setDeadLinkAlerts(val);
    await AsyncStorage.setItem('settings_deadlink_notifications_enabled', val ? 'true' : 'false');
  };

  const cycleDefaultReminder = async () => {
    const currentIdx = REMINDER_OPTIONS.findIndex(o => o.key === defaultReminder);
    const next = REMINDER_OPTIONS[(currentIdx + 1) % REMINDER_OPTIONS.length];
    setDefaultReminder(next.key);
    await AsyncStorage.setItem('settings_default_reminder', next.key);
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

  const cycleThemeMode = async () => {
    const currentIdx = THEME_OPTIONS.findIndex(o => o.key === themeMode);
    const next = THEME_OPTIONS[(currentIdx + 1) % THEME_OPTIONS.length];
    setThemeMode(next.key);
    await setAppTheme(next.key);
  };

  const currentTheme = THEME_OPTIONS.find(o => o.key === themeMode);

  const currentReminder = REMINDER_OPTIONS.find(o => o.key === defaultReminder);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 0 }}>
        <LargeTitle title={t('profile.title')} />
        <ProfileCard name="Piyush" email="piyush@example.com" badge={t('profile.pro')} />

        <SettingsCard title={t('profile.sections.sync')}>
          <SettingsRow
            icon="qr-code-outline"
            iconBg={T.violet}
            iconColor="#fff"
            title={t('profile.linkDevice')}
            description={t('profile.linkDeviceDescription')}
            right="chevron"
            onPress={() => router.push('/pairing' as any)}
          />
        </SettingsCard>

        <SettingsCard title={t('profile.sections.preferences')}>
          <SettingsRow
            icon="language-outline"
            iconBg={'#0EA5E9'}
            iconColor="#fff"
            title={t('settings.language')}
            right="chevron"
            onPress={() => setLanguagePickerVisible(true)}
          />
          <SettingsRow icon="sunny-outline" iconBg={T.violet} iconColor="#fff" title={t('profile.appearance')} description={t('profile.themeOptions.description')} type="picker" pickerLabel={`${currentTheme?.emoji} ${t(`profile.themeOptions.${currentTheme?.labelKey}` as any)}`} onPickerPress={cycleThemeMode} />
          <SettingsRow icon="folder-outline" iconBg={T.violetDeep} iconColor="#fff" title={t('profile.defaultCollection')} right="chevron" />
          <SettingsRow icon="funnel-outline" iconBg={T.warn} iconColor="#fff" title={t('profile.defaultSort')} right="chevron" />
        </SettingsCard>

        <SettingsCard title={t('profile.sections.monitoring')}>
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
        </SettingsCard>

        <SettingsCard title={t('settings.sections.saveDefaults')}>
          <SettingsRow
            icon="alarm-outline"
            iconBg={T.warn}
            iconColor="#fff"
            title={t('settings.defaultReminder.label')}
            description={t('settings.defaultReminder.description')}
            type="picker"
            pickerLabel={`${currentReminder?.emoji} ${t(`settings.defaultReminder.options.${currentReminder?.labelKey}` as any)}`}
            onPickerPress={cycleDefaultReminder}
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
          <SettingsRow icon="download-outline" iconBg={T.ink3} iconColor="#fff" title={t('profile.exportData')} right="chevron" />
          <SettingsRow icon={"upload-outline" as any} iconBg={'#F97316'} iconColor="#fff" title={t('profile.importData')} right="chevron" />
        </SettingsCard>

        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
          <TouchableOpacity activeOpacity={0.7}>
            <Text style={{ fontSize: 15, fontWeight: '500', color: T.dead }}>
              {t('profile.signOut')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ alignItems: 'center', paddingBottom: 24 }}>
          <Text style={{ fontSize: 12, color: T.ink3 }}>LinkVerse {t('profile.version')}</Text>
        </View>
      </ScrollView>

      <LanguagePicker
        visible={languagePickerVisible}
        onClose={() => setLanguagePickerVisible(false)}
      />
    </SafeAreaView>
  );
}
