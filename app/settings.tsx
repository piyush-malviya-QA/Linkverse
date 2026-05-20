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

const REMINDER_OPTIONS = [
  { key: 'tomorrow', emoji: '☀️', label: 'Tomorrow' },
  { key: '1week',   emoji: '📅', label: '1 week' },
  { key: '1month',  emoji: '🚩', label: '1 month' },
  { key: 'none',    emoji: '⊘',  label: 'None' },
] as const;

export default function Settings() {
  const { insets } = useResponsiveSize();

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
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={styles.closeBtn} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
        <Text style={styles.sectionHeader}>Background & Checks</Text>

        <SettingsRow
          label="Background link checks"
          description="Periodically check saved links for dead URLs"
          value={bgChecks}
          onToggle={() => handleBgChecksToggle(!bgChecks)}
        />

        <SettingsRow
          label="Resurface reminders"
          description="Get notified when it's time to read saved links"
          value={resurfaceReminders}
          onToggle={() => handleResurfaceToggle(!resurfaceReminders)}
        />

        <SettingsRow
          label="Dead link notifications"
          description="Alert me when a saved link goes dead"
          value={deadNotif}
          onToggle={() => handleDeadNotifToggle(!deadNotif)}
        />

        <Text style={[styles.sectionHeader, { marginTop: 24 }]}>Save Defaults</Text>

        <SettingsRow
          label="Default reminder"
          description="Pre-filled reminder choice when saving new links"
          value={false}
          onToggle={() => {}}
          type="picker"
          pickerLabel={`${currentReminder?.emoji} ${currentReminder?.label}`}
          onPickerPress={cycleDefaultReminder}
        />

        <SettingsRow
          label="Ignore private URLs by default"
          description="Auto-ignore localhost, 192.168, and internal URLs"
          value={defaultIgnore}
          onToggle={() => handleDefaultIgnoreToggle(!defaultIgnore)}
        />
      </ScrollView>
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
