import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import NavBar from '../components/NavBar';
import { Button } from '../components/Button';
import { useTheme } from '../hooks/useTheme';
import { openGetPro } from '../utils/paddle';

const BENEFITS: { key: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'sync', icon: 'sync-outline' },
  { key: 'deadLinks', icon: 'skull-outline' },
  { key: 'resurface', icon: 'time-outline' },
  { key: 'import', icon: 'download-outline' },
  { key: 'devices', icon: 'phone-portrait-outline' },
];

export default function ProScreen() {
  const { t } = useTranslation();
  const T = useTheme();
  const [busy, setBusy] = useState(false);

  const handleGetPro = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await openGetPro();
      if (result.status === 'not-signed-in') {
        Alert.alert(t('pro.signInRequired'), t('pro.signInRequiredMessage'));
      } else if (result.status === 'error') {
        Alert.alert(t('pro.checkoutErrorTitle'), result.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.canvas }} edges={['top']}>
      <NavBar title={t('pro.title')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={{ fontSize: 15, color: T.ink2, marginBottom: 20 }}>
          {t('pro.subtitle')}
        </Text>

        {BENEFITS.map(({ key, icon }) => (
          <View
            key={key}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 14,
              backgroundColor: T.surface,
              borderWidth: 1,
              borderColor: T.hairline,
              borderRadius: 14,
              padding: 14,
              marginBottom: 12,
            }}
          >
            <View
              style={{
                width: 36, height: 36, borderRadius: 10,
                backgroundColor: 'rgba(139,92,246,0.14)',
                alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}
            >
              <Ionicons name={icon} size={19} color={T.violetBright} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: T.ink }}>
                {t(`pro.benefits.${key}.title`)}
              </Text>
              <Text style={{ fontSize: 13, color: T.ink3, marginTop: 2 }}>
                {t(`pro.benefits.${key}.description`)}
              </Text>
            </View>
          </View>
        ))}

        <Button
          label={busy ? t('pro.ctaBusy') : t('pro.cta')}
          variant="primary"
          loading={busy}
          onPress={handleGetPro}
          style={{ marginTop: 8 }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
