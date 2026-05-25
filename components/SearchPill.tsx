import { View, TextInput, TouchableOpacity, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { useTranslation } from 'react-i18next';

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  onCancel?: () => void;
  placeholder?: string;
}

export default function SearchPill({ value, onChangeText, onCancel, placeholder }: Props) {
  const { t } = useTranslation();
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: N.panel,
        borderWidth: 1,
        borderColor: N.line2,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        height: 40,
      }}
    >
      <Ionicons name="search-outline" size={16} color={N.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? t('search.placeholder')}
        placeholderTextColor={N.faint}
        style={{
          flex: 1,
          fontSize: 15,
          color: N.text,
          padding: 0,
        }}
      />
      {value.length > 0 && onCancel && (
        <TouchableOpacity onPress={onCancel} activeOpacity={0.7}>
          <Text style={{ fontSize: 15, color: N.accent, fontWeight: '500' }}>{t('common.cancel')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
