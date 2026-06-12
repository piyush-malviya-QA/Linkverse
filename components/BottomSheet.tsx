import { View, Text, TouchableOpacity, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DARK } from '../constants/theme';

interface SheetAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}

interface Props {
  visible: boolean;
  title: string;
  actions: SheetAction[];
  onClose: () => void;
}

export default function BottomSheet({ visible, title, actions, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.35)',
          justifyContent: 'flex-end',
        }}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: DARK.surface,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingBottom: 30,
          }}
        >
          <View
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: DARK.hairlineStrong,
              marginTop: 10,
              marginBottom: 14,
              alignSelf: 'center',
            }}
          />
          <Text
            style={{
              fontSize: 16,
              fontWeight: '700',
              color: DARK.ink,
              paddingHorizontal: 16,
              paddingBottom: 12,
              letterSpacing: -0.01 * 16,
            }}
          >
            {title}
          </Text>
          {actions.map((action) => (
            <TouchableOpacity
              key={action.label}
              onPress={() => {
                action.onPress();
                onClose();
              }}
              activeOpacity={0.7}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                paddingHorizontal: 16,
                paddingVertical: 14,
                borderBottomWidth: 1,
                borderBottomColor: DARK.hairline,
              }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: action.danger ? 'rgba(248,113,122,0.15)' : DARK.surface2,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={action.icon}
                  size={17}
                  color={action.danger ? DARK.dead : DARK.ink2}
                />
              </View>
              <Text
                style={{
                  fontSize: 15,
                  color: action.danger ? DARK.dead : DARK.ink,
                }}
              >
                {action.label}
              </Text>
            </TouchableOpacity>
          ))}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}
