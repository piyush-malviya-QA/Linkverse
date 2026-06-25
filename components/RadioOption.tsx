import { View, Text, TouchableOpacity } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export default function RadioOption({ label, selected, onPress }: Props) {
  const T = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: 1.5,
          borderColor: selected ? T.violet : T.hairlineStrong,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected && (
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: T.violet,
            }}
          />
        )}
      </View>
      <Text style={{ fontSize: 14, color: T.ink }}>{label}</Text>
    </TouchableOpacity>
  );
}
