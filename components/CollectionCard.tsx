import { Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { DARK, MONO } from '../constants/theme';

interface Props {
  name: string;
  count: number;
  onPress: () => void;
  tintColor?: string;
}

export default function CollectionCard({ name, count, onPress, tintColor }: Props) {
  const { t } = useTranslation();
  const isNew = name === t('components.collectionCard.newCollection');

  if (isNew) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}
        style={{
          borderWidth: 1, borderStyle: 'dashed',
          borderColor: DARK.hairlineStrong,
          borderRadius: 18, minHeight: 104,
          alignItems: 'center', justifyContent: 'center', gap: 10,
        }}>
        <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: DARK.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={16} color={DARK.violetBright} />
        </View>
        <Text style={{ fontSize: 13, fontWeight: '600', color: DARK.ink2 }}>{name}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}
      style={{
        backgroundColor: DARK.surface, borderWidth: 1, borderColor: DARK.hairline,
        borderRadius: 18, padding: 14, minHeight: 104,
        overflow: 'hidden', justifyContent: 'flex-end',
      }}>
      <View style={{
        position: 'absolute', top: -30, right: -30, width: 90, height: 90,
        borderRadius: 45, backgroundColor: tintColor ?? 'rgba(124,58,237,0.18)',
      }} />
      <View style={{
        width: 34, height: 34, borderRadius: 11,
        backgroundColor: 'rgba(124,58,237,0.12)',
        borderWidth: 1, borderColor: 'rgba(167,139,250,0.22)',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <Ionicons name="folder-outline" size={16} color={DARK.violetBright} />
      </View>
      <Text style={{ fontSize: 14.5, fontWeight: '700', color: DARK.ink, marginTop: 14 }}>{name}</Text>
      <Text style={{ fontFamily: MONO, fontSize: 9.5, color: DARK.ink3, marginTop: 4, letterSpacing: 0.8 }}>
        {count} LINKS
      </Text>
    </TouchableOpacity>
  );
}
