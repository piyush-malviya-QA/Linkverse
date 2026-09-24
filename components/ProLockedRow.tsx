import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../hooks/useTheme';

interface Props {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description?: string;
}

// Drop-in replacement for a SettingsRow when the feature it represents is
// Pro-only and the current user isn't Pro. Tapping it opens the in-app
// paywall (app/pro.tsx) rather than a toggle/action, so every locked entry
// point funnels through the same upsell.
export function ProLockedRow({ icon, title, description }: Props) {
  const T = useTheme();
  const { t } = useTranslation();

  return (
    <TouchableOpacity
      onPress={() => router.push('/pro' as any)}
      activeOpacity={0.7}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        minHeight: 54,
      }}
    >
      {icon && (
        <View
          style={{
            width: 32, height: 32, borderRadius: 9,
            backgroundColor: T.surface2,
            alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}
        >
          <Ionicons name={icon} size={17} color={T.ink3} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, fontWeight: '500', color: T.ink }}>{title}</Text>
        {description && <Text style={{ fontSize: 12, color: T.ink3, marginTop: 1 }}>{description}</Text>}
      </View>
      <View
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 4,
          paddingHorizontal: 8, paddingVertical: 3,
          borderRadius: 999, backgroundColor: 'rgba(139,92,246,0.14)',
        }}
      >
        <Ionicons name="lock-closed" size={11} color={T.violetBright} />
        <Text style={{ fontSize: 11, fontWeight: '600', color: T.violetBright }}>
          {t('profile.proLocked')}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export default ProLockedRow;
