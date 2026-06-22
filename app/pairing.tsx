import React, { useEffect, useMemo, useState } from 'react'
import { View, Text, ScrollView, StyleSheet, Alert, ActivityIndicator, Platform } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { generateLibrarySecret, deriveKeys } from '../utils/yjs/crypto'
import { rehydrateYDoc } from '../utils/yjs/persistence'
import { initSyncMirror } from '../utils/yjs/syncMirror'
import { initSyncProvider } from '../utils/yjs/wsSyncProvider'
import { ydoc, markYdocInitialized, isYdocInitialized } from '../utils/yjs/ydoc'
import { PairingQR } from '../components/PairingQR'
import { Button } from '../components/Button'
import { useTheme } from '../hooks/useTheme'

let Notifications: typeof import('expo-notifications') | null = null
try { Notifications = require('expo-notifications') } catch { /* unavailable in Expo Go on Android SDK 53+ */ }

const DEFAULT_WS_URL = 'wss://sync.geassforge.com'

export default function PairingScreen() {
  const [loading, setLoading] = useState(true)
  const [paired, setPaired] = useState(false)
  const [qrData, setQrData] = useState<string | null>(null)
  const [mode, setMode] = useState<'display' | 'scan'>('display')
  const T = useTheme()
  const styles = useMemo(() => StyleSheet.create({
    container: { flex: 1, backgroundColor: T.canvas },
    content: { padding: 24 },
    title: { fontSize: 24, fontWeight: '700', color: T.ink, marginBottom: 8 },
    subtitle: { fontSize: 14, color: T.ink3, marginBottom: 32 },
    sectionLabel: { fontSize: 12, fontWeight: '600', color: T.ink3, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 16 },
    buttonRow: { marginTop: 16 },
    scanContainer: { height: 320, borderRadius: 12, overflow: 'hidden', marginBottom: 16 },
  }), [T])

  useEffect(() => {
    (async () => {
      const secret = await AsyncStorage.getItem('linkverse_library_secret')
      const wsUrl = await AsyncStorage.getItem('linkverse_ws_url') ?? DEFAULT_WS_URL
      if (secret) {
        setPaired(true)
        const { roomId } = await deriveKeys(secret)
        const data = JSON.stringify({ docId: roomId, secret, wsUrl })
        setQrData(data)
      }
      setLoading(false)
    })()
  }, [])

  const handleGenerateNew = async () => {
    setLoading(true)
    try {
      const secret = await generateLibrarySecret()
      const wsUrl = DEFAULT_WS_URL
      await AsyncStorage.setItem('linkverse_library_secret', secret)
      await AsyncStorage.setItem('linkverse_ws_url', wsUrl)
      const { encKey, roomId } = await deriveKeys(secret)
      const data = JSON.stringify({ docId: roomId, secret, wsUrl })
      setQrData(data)
      setPaired(true)

      if (!isYdocInitialized()) {
        await rehydrateYDoc(ydoc)
        initSyncMirror(ydoc)
        markYdocInitialized()
      }
      const provider = initSyncProvider({ wsUrl, roomId, encKey })
      provider.connect()
    } catch (err) {
      Alert.alert('Error', 'Failed to generate pairing key: ' + String(err))
    }
    setLoading(false)
  }

  const handleScanQR = (data: string) => {
    try {
      const { docId, secret, wsUrl } = JSON.parse(data)
      if (!secret || !wsUrl) throw new Error('Invalid QR data')
      Alert.alert(
        'Confirm Pairing',
        'Link this device to the scanned device?',
        [
          { text: 'Cancel', style: 'cancel', onPress: () => setMode('display') },
          {
            text: 'Link',
            onPress: async () => {
              await AsyncStorage.setItem('linkverse_library_secret', secret)
              await AsyncStorage.setItem('linkverse_ws_url', wsUrl)
              const { encKey, roomId } = await deriveKeys(secret)
              if (!isYdocInitialized()) {
                await rehydrateYDoc(ydoc)
                initSyncMirror(ydoc)
                markYdocInitialized()
              }
              const provider = initSyncProvider({ wsUrl: wsUrl as string, roomId, encKey })
              provider.connect()
              // Register push token so background sync notifications reach this new room immediately.
              if (Notifications) {
                Notifications.getDevicePushTokenAsync().then(token => {
                  const platform = Platform.OS === 'ios' ? 'ios' : 'android'
                  fetch(`${wsUrl as string}/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ roomId, pushToken: token.data, platform }),
                  }).catch(console.error)
                }).catch(console.error)
              }
              setPaired(true)
              setQrData(JSON.stringify({ docId: roomId, secret, wsUrl }))
              setMode('display')
            },
          },
        ]
      )
    } catch {
      Alert.alert('Invalid QR', 'The scanned QR code is not a valid Linkverse pairing code.')
      setMode('display')
    }
  }

  if (loading) return <ActivityIndicator style={{ flex: 1 }} />

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Link a Device</Text>
        <Text style={styles.subtitle}>
          Sync your links between the mobile app and Chrome extension end-to-end encrypted.
        </Text>

        {!paired ? (
          <Button onPress={handleGenerateNew} label="Set Up Sync" />
        ) : (
          <>
            <Text style={styles.sectionLabel}>Your pairing QR code</Text>
            {mode === 'display' && qrData && (
              <PairingQR qrData={qrData} mode="display" />
            )}
            {mode === 'scan' && (
              <View style={styles.scanContainer}>
                <PairingQR qrData="" mode="scan" onScanned={handleScanQR} />
              </View>
            )}
            <View style={styles.buttonRow}>
              <Button
                onPress={() => setMode(mode === 'display' ? 'scan' : 'display')}
                label={mode === 'display' ? 'Scan Another Device' : 'Show My QR'}
              />
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

