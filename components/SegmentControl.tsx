import { View, Text, TouchableOpacity } from 'react-native';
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
          <TouchableOpacity
            key={tab}
            onPress={() => onSelect(index)}
            activeOpacity={0.7}
            style={{
              flex: 1,
              paddingVertical: 6,
              paddingHorizontal: 4,
              borderRadius: 6,
              backgroundColor: isActive ? N.canvas : 'transparent',
              alignItems: 'center',
              ...(isActive && {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.08,
                shadowRadius: 3,
                elevation: 2,
              }),
            }}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: '500',
                color: isActive ? N.text : N.muted,
                textAlign: 'center',
              }}
            >
              {tab}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
