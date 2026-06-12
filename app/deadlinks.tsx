import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getLinks, deleteLinks, updateLink } from '../utils/db';
import { Alert, FlatList, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Link as LinkType } from '../interfaces/interfaces';
import { DARK, letterColor, MONO } from '../constants/theme';
import { useResponsiveSize } from '../utils/responsive';
import NavBar from '../components/NavBar';
import NavIconButton from '../components/NavIconButton';
import AlertBanner from '../components/AlertBanner';

export default function DeadLinks() {
  const { t } = useTranslation();
  const [links, setLinks] = useState<LinkType[]>([]);
  const isFocused = useIsFocused();
  const { insets } = useResponsiveSize();

  const fetchLinks = async () => {
    try {
      const all = await getLinks();
      setLinks(all.filter(l => l.status === 'dead' && !l.ignored));
    } catch {
      setLinks([]);
    }
  };

  useEffect(() => {
    if (isFocused) fetchLinks();
  }, [isFocused]);

  const handleDeleteLink = (id: string) => {
    Alert.alert(
      t('deadLinks.deleteAlert.title'),
      t('deadLinks.deleteAlert.message'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLinks([id]);
              setLinks(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert(t('common.error'), t('errors.failedDelete'));
            }
          },
        },
      ]
    );
  };

  const handleArchiveLink = (id: string) => {
    Alert.alert(
      t('deadLinks.archiveAlert.title'),
      t('deadLinks.archiveAlert.message'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('deadLinks.actions.archive'),
          onPress: async () => {
            try {
              await updateLink(id, { ignored: true });
              setLinks(prev => prev.filter(l => l.id !== id));
            } catch {
              Alert.alert(t('common.error'), t('errors.failedArchive'));
            }
          },
        },
      ]
    );
  };

  const handleDeleteAll = () => {
    Alert.alert(
      t('deadLinks.deleteAllAlert.title'),
      t('deadLinks.deleteAllAlert.message', { count: links.length }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteLinks(links.map(l => l.id));
              setLinks([]);
            } catch {
              Alert.alert(t('common.error'), t('errors.failedDelete'));
            }
          },
        },
      ]
    );
  };

  if (links.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: DARK.canvas }} edges={['top']}>
        <NavBar
          title={t('deadLinks.title')}
          onBack={() => router.back()}
          rightActions={<NavIconButton icon="ellipsis-horizontal" color={DARK.ink3} />}
        />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 32,
          }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={{ fontSize: 48, marginBottom: 12 }}>🎉</Text>
          <Text style={{ fontSize: 20, fontWeight: '600', color: DARK.ink, marginBottom: 6 }}>
            {t('deadLinks.noDeadLinks')}
          </Text>
          <Text style={{ fontSize: 15, color: DARK.ink3, textAlign: 'center' }}>
            {t('deadLinks.allHealthy')}
          </Text>

          <View
            style={{
              marginTop: 24,
              width: '100%',
              backgroundColor: 'rgba(139,92,246,0.12)',
              borderRadius: 10,
              padding: 14,
              borderWidth: 1,
              borderColor: DARK.hairlineStrong,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: DARK.violetBright, marginBottom: 4, marginTop: 8 }}>
              {t('deadLinks.howDetected')}
            </Text>
            <Text style={{ fontSize: 13, lineHeight: 20, color: DARK.violetBright }}>
              {t('deadLinks.howDetectedBody')}
            </Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: DARK.violetBright, marginBottom: 4, marginTop: 8 }}>
              {t('deadLinks.whatYouCanDo')}
            </Text>
            <Text style={{ fontSize: 13, lineHeight: 20, color: DARK.violetBright }}>
              {t('deadLinks.whatYouCanDoBody')}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const renderItem = ({ item }: { item: LinkType }) => {
    const colors = letterColor(item.domain || '');
    return (
      <View>
        <TouchableOpacity
          onPress={() => router.push(`/links/${item.id}`)}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: DARK.hairline,
            backgroundColor: DARK.surface,
          }}
        >
          <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.fg }}>
              {(item.domain || '?').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '500', color: DARK.ink }}>
              {item.title || item.url}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 12, color: DARK.dead, fontFamily: MONO, marginTop: 2 }}>
              {item.url}
            </Text>
          </View>
        </TouchableOpacity>
        <View
          style={{
            flexDirection: 'row',
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderBottomColor: DARK.hairline,
            backgroundColor: DARK.surface,
          }}
        >
          <TouchableOpacity onPress={() => router.push(`/links/${item.id}`)} activeOpacity={0.7}>
            <Text style={{ fontSize: 12, color: DARK.violet, fontWeight: '500', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: DARK.hairlineStrong, backgroundColor: 'rgba(124,58,237,0.15)' }}>{t('deadLinks.actions.fixUrl')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleArchiveLink(item.id)} activeOpacity={0.7}>
            <Text style={{ fontSize: 12, color: DARK.ink2, fontWeight: '500', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: DARK.hairline, backgroundColor: DARK.surface }}>{t('deadLinks.actions.archive')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleDeleteLink(item.id)} activeOpacity={0.7}>
            <Text style={{ fontSize: 12, color: DARK.dead, fontWeight: '500', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(248,113,122,0.15)', backgroundColor: DARK.surface }}>{t('deadLinks.actions.delete')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: DARK.canvas }} edges={['top']}>
      <NavBar
        title={t('deadLinks.title')}
        onBack={() => router.back()}
        rightActions={<NavIconButton icon="ellipsis-horizontal" color={DARK.ink3} />}
      />
      <AlertBanner
        message={t('deadLinks.brokenBanner', { count: links.length })}
      />
      <Text style={{ paddingHorizontal: 16, paddingVertical: 10, fontSize: 12, color: DARK.ink3, fontFamily: MONO }}>
        {t('deadLinks.lastChecked', { count: links.length })}
      </Text>
      <FlatList
        data={links}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
      />
      <View style={{ margin: 16, backgroundColor: DARK.surface, borderRadius: 12, padding: 12, alignItems: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: DARK.ink, marginBottom: 4 }}>{t('deadLinks.bulkActions')}</Text>
        <Text style={{ fontSize: 12, color: DARK.ink3, marginBottom: 10 }}>{t('deadLinks.bulkHint')}</Text>
        <TouchableOpacity
          onPress={handleDeleteAll}
          activeOpacity={0.7}
          style={{ height: 36, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: DARK.hairline, backgroundColor: DARK.surface, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 13, color: DARK.dead, fontWeight: '500' }}>{t('deadLinks.deleteAll', { count: links.length })}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
