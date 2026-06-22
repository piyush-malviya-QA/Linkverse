import { View, TextInput, TouchableOpacity, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { useTranslation } from 'react-i18next';

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  onCancel?: () => void;
  placeholder?: string;
}

export default function SearchPill({ value, onChangeText, onCancel, placeholder }: Props) {
  const { t } = useTranslation();
  const T = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: T.surface,
        borderWidth: 1,
        borderColor: T.hairlineStrong,
        borderRadius: 15,
        paddingHorizontal: 12,
        paddingVertical: 10,
        height: 44,
      }}
    >
      <Ionicons name="search-outline" size={16} color={T.ink3} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? t('search.placeholder')}
        placeholderTextColor={T.ink3}
        style={{
          flex: 1,
          fontSize: 15,
          color: T.ink,
          padding: 0,
        }}
      />
      {value.length > 0 && onCancel && (
        <TouchableOpacity onPress={onCancel} activeOpacity={0.7}>
          <Text style={{ fontSize: 15, color: T.violetBright, fontWeight: '500' }}>{t('common.cancel')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
