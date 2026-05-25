import { Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { N, MONO } from '../constants/theme';

interface Props {
  name: string;
  count: number;
  onPress: () => void;
}

export default function CollectionCard({ name, count, onPress }: Props) {
  const { t } = useTranslation();
  const isNewButton = name === t('components.collectionCard.newCollection');

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        backgroundColor: N.canvas,
        borderWidth: 1,
        borderStyle: isNewButton ? 'dashed' : 'solid',
        borderColor: N.line2,
        borderRadius: 12,
        padding: 14,
        flexDirection: 'column',
        gap: 6,
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 14, fontWeight: '600', color: isNewButton ? N.muted : N.text }}>{isNewButton ? t('components.collectionCard.newCollection') : name}</Text>
      {!isNewButton && <Text style={{ fontSize: 12, color: N.muted, fontFamily: MONO }}>{t('components.collectionCard.links', { count })}</Text>}
    </TouchableOpacity>
  );
}
