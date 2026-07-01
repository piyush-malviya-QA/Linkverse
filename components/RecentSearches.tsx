import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { useTranslation } from 'react-i18next';

interface Props {
  searches: string[];
  onSelect: (term: string) => void;
  onClearAll: () => void;
}

export default function RecentSearches({ searches, onSelect, onClearAll }: Props) {
  const T = useTheme();
  const { t } = useTranslation();

  if (searches.length === 0) return null;

  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: T.ink }}>{t('search.recentSearches')}</Text>
        <TouchableOpacity onPress={onClearAll} activeOpacity={0.6}>
          <Text style={{ fontSize: 13, color: T.violet, fontWeight: '500' }}>{t('search.clearAll')}</Text>
        </TouchableOpacity>
      </View>

      {searches.map((term) => (
        <TouchableOpacity
          key={term}
          onPress={() => onSelect(term)}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            backgroundColor: T.surface,
            borderWidth: 1,
            borderColor: T.hairline,
            borderRadius: 14,
            paddingVertical: 13,
            paddingHorizontal: 14,
            marginBottom: 10,
          }}
        >
          <Ionicons name="time-outline" size={20} color={T.violet} />
          <Text style={{ flex: 1, fontSize: 15, color: T.ink }} numberOfLines={1}>{term}</Text>
          <Ionicons name="arrow-up-outline" size={16} color={T.violet} style={{ transform: [{ rotate: '45deg' }] }} />
        </TouchableOpacity>
      ))}
    </View>
  );
}
