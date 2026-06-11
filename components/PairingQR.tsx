import React, { useState } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { CameraView, useCameraPermissions } from 'expo-camera'

interface PairingQRProps {
  qrData: string
  onScanned?: (data: string) => void
  mode: 'display' | 'scan'
}

export function PairingQR({ qrData, onScanned, mode }: PairingQRProps) {
  const [permission, requestPermission] = useCameraPermissions()
  const [scanned, setScanned] = useState(false)

  if (mode === 'display') {
    return (
      <View style={styles.container}>
        <QRCode value={qrData} size={220} backgroundColor="#0b0d12" color="#e6e9ef" />
        <Text style={styles.hint}>Scan this with the Chrome extension's pairing page</Text>
      </View>
    )
  }

  if (!permission) return <ActivityIndicator />
  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.hint}>Camera permission needed to scan QR code</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Grant Camera Permission</Text>
        </TouchableOpacity>
      </View>
    )
  }

  return (
    <View style={styles.cameraContainer}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        onBarcodeScanned={scanned ? undefined : ({ data }) => {
          setScanned(true)
          onScanned?.(data)
        }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      />
      {scanned && (
        <View style={styles.scannedOverlay}>
          <Text style={styles.scannedText}>QR Code Scanned</Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', padding: 24 },
  hint: { marginTop: 16, textAlign: 'center', color: '#8a93a6', fontSize: 13 },
  button: { marginTop: 16, backgroundColor: '#7cc4ff', borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { color: '#0b0d12', fontWeight: '600' },
  cameraContainer: { flex: 1, position: 'relative' },
  scannedOverlay: { position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center' },
  scannedText: { backgroundColor: '#6fe39a', color: '#0b0d12', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, fontWeight: '600' },
})
