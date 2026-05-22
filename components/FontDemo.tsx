import { Text, View } from 'react-native';

export function FontDemo() {
  return (
    <View className="p-4">
      <Text style={{ fontFamily: 'Satoshi-Variable', fontSize: 24, fontWeight: '600' }}>
        Satoshi Font Test
      </Text>
      <Text style={{ fontFamily: 'Satoshi-Regular', fontSize: 16 }}>
        This uses Satoshi-Regular
      </Text>
      <Text style={{ fontFamily: 'Satoshi-Bold', fontSize: 16 }}>
        This uses Satoshi-Bold
      </Text>
    </View>
  );
}
