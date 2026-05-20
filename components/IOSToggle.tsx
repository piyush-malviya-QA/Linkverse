import { Pressable, View } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  value: boolean;
  onValueChange: (v: boolean) => void;
}

export default function IOSToggle({ value, onValueChange }: Props) {
  return (
    <Pressable onPress={() => onValueChange(!value)}>
      <View
        style={{
          width: 50,
          height: 30,
          borderRadius: 15,
          backgroundColor: value ? N.green : N.lineStrong,
          justifyContent: 'center',
          paddingHorizontal: 2,
        }}
      >
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: '#fff',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            transform: [{ translateX: value ? 20 : 0 }],
          }}
        />
      </View>
    </Pressable>
  );
}
