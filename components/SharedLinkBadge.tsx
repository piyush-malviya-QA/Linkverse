import { StyleSheet, Text, View } from 'react-native';
import { Link } from '../interfaces/interfaces';
import { formatSharedDate, getSharedByDisplayName, isSharedLink } from '../utils/linkSharing';

interface SharedLinkBadgeProps {
  link: Link;
}

export default function SharedLinkBadge({ link }: SharedLinkBadgeProps) {
  if (!isSharedLink(link)) return null;

  const sharedByName = getSharedByDisplayName(link);
  const sharedDate = formatSharedDate(link);

  return (
    <View style={styles.container}>
      <Text style={styles.icon}>👥</Text>
      <Text style={styles.text}>
        Shared by {sharedByName}
        {sharedDate && ` · ${sharedDate}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  icon: {
    fontSize: 12,
    marginRight: 4,
  },
  text: {
    fontSize: 11,
    color: '#4338CA',
    fontWeight: '500',
  },
});
