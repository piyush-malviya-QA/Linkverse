import { View } from 'react-native';
import { N } from '../constants/theme';
import type { Link } from '../interfaces/interfaces';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
  errorDetail?: Link['errorDetail'];
}

const COLORS: Record<string, string> = {
  alive: N.green,
  dead: N.red,
  unknown: N.faint,
  auth_gated: N.amber,
  bot_blocked: N.red,
  rate_limited: N.amber,
  bad_request: N.faint,
  timeout: N.orange,
  connection_failed: N.red,
};

export default function StatusDot({ status, errorDetail }: Props) {
  const color = status !== 'unknown'
    ? (COLORS[status] || COLORS.unknown)
    : (errorDetail ? (COLORS[errorDetail] || COLORS.unknown) : COLORS.unknown);

  return (
    <View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: color,
      }}
    />
  );
}
