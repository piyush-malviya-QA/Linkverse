import { generateLibrarySecret, deriveKeys, encrypt, decrypt, bytesToBase64, base64ToBytes } from '../crypto'

const { webcrypto } = require('crypto')
global.crypto = webcrypto as Crypto

test('generateLibrarySecret produces 32-byte base64 string', async () => {
  const secret = await generateLibrarySecret()
  const bytes = base64ToBytes(secret)
  expect(bytes.length).toBe(32)
})

test('deriveKeys produces stable roomId for same secret', async () => {
  const secret = await generateLibrarySecret()
  const { roomId: id1 } = await deriveKeys(secret)
  const { roomId: id2 } = await deriveKeys(secret)
  expect(id1).toBe(id2)
  expect(id1).toMatch(/^[0-9a-f]{64}$/)
})

test('encrypt+decrypt round-trip', async () => {
  const secret = await generateLibrarySecret()
  const { encKey } = await deriveKeys(secret)
  const plaintext = new TextEncoder().encode('hello sync world')
  const ciphertext = await encrypt(plaintext, encKey)
  const decrypted = await decrypt(ciphertext, encKey)
  expect(new TextDecoder().decode(decrypted)).toBe('hello sync world')
})

test('different encryptions of same plaintext differ (fresh nonce each time)', async () => {
  const secret = await generateLibrarySecret()
  const { encKey } = await deriveKeys(secret)
  const pt = new TextEncoder().encode('same message')
  const c1 = await encrypt(pt, encKey)
  const c2 = await encrypt(pt, encKey)
  expect(c1).not.toBe(c2)
})

test('decrypt throws on tampered ciphertext', async () => {
  const secret = await generateLibrarySecret()
  const { encKey } = await deriveKeys(secret)
  const ciphertext = await encrypt(new TextEncoder().encode('secret'), encKey)
  const bytes = base64ToBytes(ciphertext)
  bytes[bytes.length - 1] ^= 0xff
  const tampered = bytesToBase64(bytes)
  await expect(decrypt(tampered, encKey)).rejects.toThrow()
})
