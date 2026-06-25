import { View, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MONO } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

interface Props {
  name: string;
  email: string;
  badge?: string;
}

export default function ProfileCard({ name, email, badge }: Props) {
  const T = useTheme();
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 20 }}>
      {/* Violet glow blob behind avatar */}
      <View style={{
        position: 'absolute', top: 0, left: 16, width: 80, height: 80,
        backgroundColor: 'rgba(124,58,237,0.18)',
        borderRadius: 40,
        transform: [{ scaleX: 2 }],
      }} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <LinearGradient
          colors={['#7C3AED', '#A855F7']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 18, fontWeight: '800', color: '#fff', letterSpacing: -0.3 }}>{initials}</Text>
        </LinearGradient>

        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: T.ink, letterSpacing: -0.3 }}>{name}</Text>
            {badge && (
              <View style={{
                paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
                backgroundColor: 'rgba(139,92,246,0.18)',
              }}>
                <Text style={{ fontFamily: MONO, fontSize: 10, fontWeight: '700', color: T.violetBright, letterSpacing: 0.5 }}>{badge}</Text>
              </View>
            )}
          </View>
          <Text style={{ fontSize: 13, color: T.ink3, marginTop: 3 }}>{email}</Text>
        </View>
      </View>
    </View>
  );
}
