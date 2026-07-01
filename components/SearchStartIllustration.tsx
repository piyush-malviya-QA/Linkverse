import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { useTranslation } from 'react-i18next';

export default function SearchStartIllustration() {
  const T = useTheme();
  const { t } = useTranslation();

  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 32 }}>
      <View
        style={{
          width: 140,
          height: 140,
          borderRadius: 70,
          backgroundColor: 'rgba(124,58,237,0.12)',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 20,
        }}
      >
        <Ionicons name="sparkles-outline" size={16} color={T.violet} style={{ position: 'absolute', top: 14, left: 14, opacity: 0.6 }} />
        <Ionicons name="sparkles-outline" size={12} color={T.violet} style={{ position: 'absolute', top: 24, right: 10, opacity: 0.5 }} />
        <Ionicons name="sparkles-outline" size={14} color={T.violet} style={{ position: 'absolute', bottom: 12, left: 4, opacity: 0.5 }} />
        <Ionicons name="sparkles-outline" size={18} color={T.violet} style={{ position: 'absolute', bottom: 20, right: 16, opacity: 0.6 }} />
        <Ionicons name="search" size={60} color={T.violet} />
      </View>
      <Text style={{ fontSize: 18, fontWeight: '700', color: T.ink, marginBottom: 6 }}>
        {t('search.startSearchingTitle')}
      </Text>
      <Text style={{ fontSize: 14, color: T.ink3, textAlign: 'center', lineHeight: 20 }}>
        {t('search.startSearchingSubtitle')}
      </Text>
    </View>
  );
}
