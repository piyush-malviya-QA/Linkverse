import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { N } from '../../constants/theme';

export default function CollectionsScreen() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Collections</Text>
      </View>
      <View style={styles.center}>
        <Text style={styles.emoji}>🗂️</Text>
        <Text style={styles.subtitle}>Collections coming soon</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: N.surface },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: N.line,
  },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.03, color: N.ink },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  emoji: { fontSize: 40, marginBottom: 6 },
  subtitle: { fontSize: 14, color: N.muted },
});
