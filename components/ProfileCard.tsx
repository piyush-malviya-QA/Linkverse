import { View, Text } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  name: string;
  email: string;
  badge?: string;
}

export default function ProfileCard({ name, email, badge }: Props) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: N.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 14, fontWeight: '700', color: N.accentText }}>{initials}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: N.text }}>{name}</Text>
          {badge && (
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 4,
                backgroundColor: N.accentSoft,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: N.accentText }}>{badge}</Text>
            </View>
          )}
        </View>
        <Text style={{ fontSize: 13, color: N.muted, marginTop: 2 }}>{email}</Text>
      </View>
    </View>
  );
}
