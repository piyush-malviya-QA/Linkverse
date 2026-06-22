import { View, Text, Pressable } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface Props {
  tabs: string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}

export default function SegmentControl({ tabs, selectedIndex, onSelect }: Props) {
  const T = useTheme();
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginTop: 16,
        marginBottom: 4,
        flexDirection: 'row',
        backgroundColor: T.surface,
        borderWidth: 1,
        borderColor: T.hairline,
        borderRadius: 13,
        padding: 3,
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
              paddingVertical: 7,
              paddingHorizontal: 4,
              borderRadius: 10,
              backgroundColor: isActive ? T.surface3 : 'transparent',
              alignItems: 'center',
              shadowColor: isActive ? 'rgba(0,0,0,0.4)' : 'transparent',
              shadowOpacity: isActive ? 0.4 : 0,
              shadowRadius: isActive ? 4 : 0,
              shadowOffset: { width: 0, height: 2 },
              elevation: isActive ? 2 : 0,
            }}
          >
            <Text
              style={{
                fontSize: 13,
                fontWeight: '600',
                color: isActive ? T.ink : T.ink3,
                textAlign: 'center',
              }}
            >
              {tab}
            </Text>
            {isActive && (
              <View
                style={{
                  position: 'absolute',
                  bottom: 4,
                  width: 14,
                  height: 2,
                  borderRadius: 2,
                  backgroundColor: T.violetBright,
                  transform: [{ translateX: -7 }],
                  left: '50%',
                }}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
