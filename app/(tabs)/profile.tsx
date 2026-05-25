import { useState } from 'react';
import { ScrollView, Text, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { N } from '../../constants/theme';
import LargeTitle from '../../components/LargeTitle';
import ProfileCard from '../../components/ProfileCard';
import SettingsCard from '../../components/SettingsCard';
import SettingsRow from '../../components/SettingsRow';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const [healthChecks, setHealthChecks] = useState(true);
  const [deadLinkAlerts, setDeadLinkAlerts] = useState(true);
  const [resurfaceReminders, setResurfaceReminders] = useState(true);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 0 }}>
        <LargeTitle title={t('profile.title')} />
        <ProfileCard name="Piyush" email="piyush@example.com" badge={t('profile.pro')} />

        <SettingsCard title={t('profile.sections.preferences')}>
          <SettingsRow icon="sunny-outline" iconBg={N.accent} iconColor="#fff" title={t('profile.appearance')} right="chevron" />
          <SettingsRow icon="folder-outline" iconBg={N.purple} iconColor="#fff" title={t('profile.defaultCollection')} right="chevron" />
          <SettingsRow icon="funnel-outline" iconBg={N.amber} iconColor="#fff" title={t('profile.defaultSort')} right="chevron" />
        </SettingsCard>

        <SettingsCard title={t('profile.sections.monitoring')}>
          <SettingsRow icon="pulse-outline" iconBg={N.green} iconColor="#fff" title={t('profile.healthChecks')} right="toggle" toggleValue={healthChecks} onToggleChange={setHealthChecks} />
          <SettingsRow icon="skull-outline" iconBg={N.red} iconColor="#fff" title={t('profile.deadLinkAlerts')} right="toggle" toggleValue={deadLinkAlerts} onToggleChange={setDeadLinkAlerts} />
          <SettingsRow icon="time-outline" iconBg={N.blue} iconColor="#fff" title={t('profile.resurfaceReminders')} right="toggle" toggleValue={resurfaceReminders} onToggleChange={setResurfaceReminders} />
        </SettingsCard>

        <SettingsCard title={t('profile.sections.data')}>
          <SettingsRow icon="download-outline" iconBg={N.muted} iconColor="#fff" title={t('profile.exportData')} right="chevron" />
          <SettingsRow icon={"upload-outline" as any} iconBg={N.orange} iconColor="#fff" title={t('profile.importData')} right="chevron" />
        </SettingsCard>

        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
          <TouchableOpacity activeOpacity={0.7}>
            <Text style={{ fontSize: 15, fontWeight: '500', color: N.red }}>
              {t('profile.signOut')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ alignItems: 'center', paddingBottom: 24 }}>
          <Text style={{ fontSize: 12, color: N.faint }}>LinkVerse {t('profile.version')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
