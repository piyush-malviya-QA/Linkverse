// Crypto for Yjs sync pairing/encryption, built on expo-crypto instead of
// WebCrypto: Hermes release builds have no global.crypto.subtle (see
// utils/polyfills.ts). HKDF-SHA256 is implemented here on top of
// Crypto.digest and must stay byte-compatible with the original WebCrypto
// parameters (32 zero-byte salt, 'linkverse-enc-key-v1'/'linkverse-room-id-v1'
// info strings) so already-paired devices keep working.
import * as Crypto from 'expo-crypto'

export type SyncEncKey = Crypto.AESEncryptionKey

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function generateLibrarySecret(): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return bytesToBase64(bytes)
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data as BufferSource)
  return new Uint8Array(digest)
}

const HMAC_BLOCK_SIZE = 64

async function hmacSha256(key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  let keyBlock = key
  if (keyBlock.length > HMAC_BLOCK_SIZE) keyBlock = await sha256(keyBlock)

  const ipad = new Uint8Array(HMAC_BLOCK_SIZE)
  const opad = new Uint8Array(HMAC_BLOCK_SIZE)
  for (let i = 0; i < HMAC_BLOCK_SIZE; i++) {
    const k = i < keyBlock.length ? keyBlock[i] : 0
    ipad[i] = k ^ 0x36
    opad[i] = k ^ 0x5c
  }

  const inner = new Uint8Array(HMAC_BLOCK_SIZE + message.length)
  inner.set(ipad, 0)
  inner.set(message, HMAC_BLOCK_SIZE)
  const innerHash = await sha256(inner)

  const outer = new Uint8Array(HMAC_BLOCK_SIZE + innerHash.length)
  outer.set(opad, 0)
  outer.set(innerHash, HMAC_BLOCK_SIZE)
  return sha256(outer)
}

// HKDF-SHA256 (RFC 5869)
async function hkdfSha256(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number
): Promise<Uint8Array> {
  const prk = await hmacSha256(salt, ikm)
  const out = new Uint8Array(length)
  let prev: Uint8Array = new Uint8Array(0)
  let written = 0
  for (let counter = 1; written < length; counter++) {
    const input = new Uint8Array(prev.length + info.length + 1)
    input.set(prev, 0)
    input.set(info, prev.length)
    input[prev.length + info.length] = counter
    prev = await hmacSha256(prk, input)
    out.set(prev.slice(0, Math.min(prev.length, length - written)), written)
    written += prev.length
  }
  return out
}

export async function deriveKeys(
  librarySecret: string
): Promise<{ encKey: SyncEncKey; roomId: string }> {
  const secretBytes = base64ToBytes(librarySecret)
  const salt = new Uint8Array(32)

  const encKeyBytes = await hkdfSha256(
    secretBytes,
    salt,
    new TextEncoder().encode('linkverse-enc-key-v1'),
    32
  )
  const encKey = await Crypto.AESEncryptionKey.import(encKeyBytes)

  const roomIdBytes = await hkdfSha256(
    secretBytes,
    salt,
    new TextEncoder().encode('linkverse-room-id-v1'),
    32
  )

  return { encKey, roomId: bytesToHex(roomIdBytes) }
}

// Wire format: base64(nonce(12) || ciphertext || tag(16)), identical to the
// previous WebCrypto AES-GCM output (which appends the tag to the ciphertext).
export async function encrypt(plaintext: Uint8Array, encKey: SyncEncKey): Promise<string> {
  const sealed = await Crypto.aesEncryptAsync(plaintext, encKey, { nonce: { length: 12 }, tagLength: 16 })
  const combined = await sealed.combined()
  return bytesToBase64(combined)
}

export async function decrypt(payload: string, encKey: SyncEncKey): Promise<Uint8Array> {
  const raw = base64ToBytes(payload)
  if (raw.length < 28) throw new Error('Payload too short to be valid ciphertext')
  const sealed = Crypto.AESSealedData.fromCombined(raw, { ivLength: 12, tagLength: 16 })
  return Crypto.aesDecryptAsync(sealed, encKey, { output: 'bytes' })
}
