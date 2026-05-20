import { useState } from 'react';
import { ScrollView, Text, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { N } from '../../constants/theme';
import LargeTitle from '../../components/LargeTitle';
import ProfileCard from '../../components/ProfileCard';
import SettingsCard from '../../components/SettingsCard';
import SettingsRow from '../../components/SettingsRow';

export default function ProfileScreen() {
  const [healthChecks, setHealthChecks] = useState(true);
  const [deadLinkAlerts, setDeadLinkAlerts] = useState(true);
  const [resurfaceReminders, setResurfaceReminders] = useState(true);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.surface }} edges={['top']}>
      <ScrollView>
        <LargeTitle title="Settings" />
        <ProfileCard name="Piyush" email="piyush@example.com" badge="Pro" />

        <SettingsCard title="Preferences">
          <SettingsRow
            icon="sunny-outline"
            iconBg={N.amberSoft}
            iconColor={N.amber}
            title="Appearance"
            right="chevron"
          />
          <SettingsRow
            icon="folder-outline"
            iconBg={N.blueSoft}
            iconColor={N.blue}
            title="Default collection"
            right="chevron"
          />
          <SettingsRow
            icon="funnel-outline"
            iconBg={N.purpleSoft}
            iconColor={N.purple}
            title="Default sort"
            right="chevron"
          />
        </SettingsCard>

        <SettingsCard title="Monitoring">
          <SettingsRow
            icon="pulse-outline"
            iconBg={N.greenSoft}
            iconColor={N.green}
            title="Health checks"
            right="toggle"
            toggleValue={healthChecks}
            onToggleChange={setHealthChecks}
          />
          <SettingsRow
            icon="skull-outline"
            iconBg={N.redSoft}
            iconColor={N.red}
            title="Dead link alerts"
            right="toggle"
            toggleValue={deadLinkAlerts}
            onToggleChange={setDeadLinkAlerts}
          />
          <SettingsRow
            icon="time-outline"
            iconBg={N.amberSoft}
            iconColor={N.amber}
            title="Resurface reminders"
            right="toggle"
            toggleValue={resurfaceReminders}
            onToggleChange={setResurfaceReminders}
          />
        </SettingsCard>

        <SettingsCard title="Data">
          <SettingsRow
            icon="download-outline"
            iconBg={N.blueSoft}
            iconColor={N.blue}
            title="Export data"
            right="chevron"
          />
          <SettingsRow
            icon={"upload-outline" as any}
            iconBg={N.greenSoft}
            iconColor={N.green}
            title="Import data"
            right="chevron"
          />
        </SettingsCard>

        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
          <TouchableOpacity activeOpacity={0.7}>
            <Text style={{ fontSize: 15, fontWeight: '500', color: N.red }}>
              Sign out
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ alignItems: 'center', paddingBottom: 24 }}>
          <Text style={{ fontSize: 12, color: N.faint }}>LinkVerse v1.0.0</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
