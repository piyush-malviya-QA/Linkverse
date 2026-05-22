import { View, Text, Pressable } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  tabs: string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}

export default function SegmentControl({ tabs, selectedIndex, onSelect }: Props) {
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 12,
        flexDirection: 'row',
        backgroundColor: N.panel2,
        borderRadius: 8,
        padding: 2,
        gap: 2,
      }}
    >
      {tabs.map((tab, index) => {
        const isActive = index === selectedIndex;
        return (
          <Pressable
            key={tab}
            onPress={() => onSelect(index)}
            style={{
              flex: 1,
              paddingVertical: 6,
              paddingHorizontal: 4,
              borderRadius: 6,
              backgroundColor: isActive ? N.accent : 'transparent',
              alignItems: 'center',
            }}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: isActive ? '600' : '500',
                color: isActive ? '#FFFFFF' : N.muted,
                textAlign: 'center',
              }}
            >
              {tab}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
