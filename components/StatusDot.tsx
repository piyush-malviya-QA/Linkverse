import { View } from 'react-native';
import { useTheme } from '../hooks/useTheme';
import type { Link } from '../interfaces/interfaces';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
  errorDetail?: Link['errorDetail'];
}

export default function StatusDot({ status, errorDetail }: Props) {
  const T = useTheme();

  const COLORS: Record<string, { color: string; shadowColor?: string; shadowRadius?: number }> = {
    alive:            { color: T.alive,  shadowColor: 'rgba(52,211,153,0.6)',  shadowRadius: 3 },
    dead:             { color: T.dead,   shadowColor: 'rgba(248,113,122,0.6)', shadowRadius: 3 },
    unknown:          { color: T.ink3 },
    auth_gated:       { color: T.dead,   shadowColor: 'rgba(248,113,122,0.6)', shadowRadius: 3 },
    bot_blocked:      { color: T.dead,   shadowColor: 'rgba(248,113,122,0.6)', shadowRadius: 3 },
    rate_limited:     { color: T.ink3 },
    bad_request:      { color: T.ink3 },
    timeout:          { color: T.dead,   shadowColor: 'rgba(248,113,122,0.6)', shadowRadius: 3 },
    connection_failed:{ color: T.dead,   shadowColor: 'rgba(248,113,122,0.6)', shadowRadius: 3 },
  };

  const config = status !== 'unknown'
    ? (COLORS[status] || COLORS.unknown)
    : (errorDetail ? (COLORS[errorDetail] || COLORS.unknown) : COLORS.unknown);

  return (
    <View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: config.color,
        shadowColor: config.shadowColor,
        shadowOffset: { width: 0, height: 0 },
        shadowRadius: config.shadowRadius ?? 0,
        shadowOpacity: config.shadowColor ? 1 : 0,
      }}
    />
  );
}
