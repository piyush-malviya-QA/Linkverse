import { View, TextInput, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';
import { useTranslation } from 'react-i18next';

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  onCancel?: () => void;
  onSubmitEditing?: () => void;
  placeholder?: string;
}

export default function SearchPill({ value, onChangeText, onCancel, onSubmitEditing, placeholder }: Props) {
  const { t } = useTranslation();
  const T = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: T.surface,
        borderWidth: 1.5,
        borderColor: 'rgba(124,58,237,0.35)',
        borderRadius: 18,
        paddingHorizontal: 16,
        paddingVertical: 12,
        height: 52,
      }}
    >
      <Ionicons name="search-outline" size={20} color={T.ink3} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        returnKeyType="search"
        placeholder={placeholder ?? t('search.placeholder')}
        placeholderTextColor={T.ink3}
        style={{
          flex: 1,
          fontSize: 16,
          color: T.ink,
          padding: 0,
        }}
      />
      {value.length > 0 && onCancel && (
        <TouchableOpacity
          onPress={onCancel}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: T.violet,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="close" size={14} color="#fff" />
        </TouchableOpacity>
      )}
    </View>
  );
}
