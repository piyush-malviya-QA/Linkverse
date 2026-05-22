import { Text, TouchableOpacity } from 'react-native';
import { N, MONO } from '../constants/theme';

interface Props {
  name: string;
  count: number;
  onPress: () => void;
}

export default function CollectionCard({ name, count, onPress }: Props) {
  const isNewButton = name === 'New collection';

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
      <Text style={{ fontSize: 14, fontWeight: '600', color: isNewButton ? N.muted : N.text }}>{name}</Text>
      {!isNewButton && <Text style={{ fontSize: 12, color: N.muted, fontFamily: MONO }}>{count} links</Text>}
    </TouchableOpacity>
  );
}
