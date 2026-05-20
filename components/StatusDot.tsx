import { View } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
}

const COLORS = {
  alive: N.green,
  dead: N.red,
  unknown: N.faint,
};

export default function StatusDot({ status }: Props) {
  return (
    <View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS[status] || COLORS.unknown,
      }}
    />
  );
}
