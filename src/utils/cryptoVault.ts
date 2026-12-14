/**
 * cryptoVault.ts
 * Zero-dependency cryptographic engine for Money-Honey:
 * - FIPS 180-4 SHA-256
 * - RFC 2104 HMAC-SHA256
 * - RFC 2898 PBKDF2-HMAC-SHA256 (60,000 iterations, WebCrypto accelerated with identical pure-JS fallback)
 * - Authenticated Encryption (SHA-256 CTR + HMAC-SHA256 EtM with random 128-bit nonce)
 *   for protecting Bank App credentials, App Lock PINs, and encrypted vault backups.
 */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const utf8: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let charcode = str.charCodeAt(i);
    if (charcode < 0x80) utf8.push(charcode);
    else if (charcode < 0x800) {
      utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
    } else if (charcode < 0xd800 || charcode >= 0xe000) {
      utf8.push(0xe0 | (charcode >> 12), 0x80 | ((charcode >> 6) & 0x3f), 0x80 | (charcode & 0x3f));
    } else {
      i++;
      charcode = 0x10000 + (((charcode & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      utf8.push(
        0xf0 | (charcode >> 18),
        0x80 | ((charcode >> 12) & 0x3f),
        0x80 | ((charcode >> 6) & 0x3f),
        0x80 | (charcode & 0x3f)
      );
    }
  }
  return new Uint8Array(utf8);
}

function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const c = bytes[i++];
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if (c >= 0xc0 && c < 0xe0) {
      out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if (c >= 0xe0 && c < 0xf0) {
      out += String.fromCharCode(((c & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    } else {
      const code =
        (((c & 0x07) << 18) |
          ((bytes[i++] & 0x3f) << 12) |
          ((bytes[i++] & 0x3f) << 6) |
          (bytes[i++] & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (code >> 10), 0xdc00 + (code & 0x3ff));
    }
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  try {
    if (typeof globalThis !== 'undefined' && (globalThis as any).crypto?.getRandomValues) {
      (globalThis as any).crypto.getRandomValues(out);
      return out;
    }
  } catch (e) {}
  for (let i = 0; i < length; i++) {
    out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

/**
 * Pure-JS FIPS 180-4 SHA-256 returning 32 raw bytes
 */
export function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const padLen = ((56 - ((data.length + 1) % 64)) + 64) % 64;
  const totalLen = data.length + 1 + padLen + 8;
  const buf = new Uint8Array(totalLen);
  buf.set(data, 0);
  buf[data.length] = 0x80;

  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  buf[totalLen - 8] = (highBits >>> 24) & 0xff;
  buf[totalLen - 7] = (highBits >>> 16) & 0xff;
  buf[totalLen - 6] = (highBits >>> 8) & 0xff;
  buf[totalLen - 5] = highBits & 0xff;
  buf[totalLen - 4] = (lowBits >>> 24) & 0xff;
  buf[totalLen - 3] = (lowBits >>> 16) & 0xff;
  buf[totalLen - 2] = (lowBits >>> 8) & 0xff;
  buf[totalLen - 1] = lowBits & 0xff;

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = ((buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const v15 = w[i - 15];
      const v2 = w[i - 2];
      const s0 = ((v15 >>> 7) | (v15 << 25)) ^ ((v15 >>> 18) | (v15 << 14)) ^ (v15 >>> 3);
      const s1 = ((v2 >>> 17) | (v2 << 15)) ^ ((v2 >>> 19) | (v2 << 13)) ^ (v2 >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (hs[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (hs[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (hs[i] >>> 8) & 0xff;
    out[i * 4 + 3] = hs[i] & 0xff;
  }
  return out;
}

export function hmacSha256Bytes(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const blockSize = 64;
  let k = key;
  if (k.length > blockSize) {
    k = sha256Bytes(k);
  }
  const oPad = new Uint8Array(blockSize + 32);
  const iPad = new Uint8Array(blockSize + msg.length);
  for (let i = 0; i < blockSize; i++) {
    const kb = i < k.length ? k[i] : 0;
    oPad[i] = kb ^ 0x5c;
    iPad[i] = kb ^ 0x36;
  }
  iPad.set(msg, blockSize);
  const inner = sha256Bytes(iPad);
  oPad.set(inner, blockSize);
  return sha256Bytes(oPad);
}

/**
 * Pure-JS PBKDF2-HMAC-SHA256 (32-byte output)
 */
export function pbkdf2Sha256Sync(password: string, salt: string, iterations: number = 60000): string {
  const pwBytes = utf8ToBytes(password);
  const saltBytes = utf8ToBytes(salt);
  const block = new Uint8Array(saltBytes.length + 4);
  block.set(saltBytes, 0);
  block[saltBytes.length] = 0;
  block[saltBytes.length + 1] = 0;
  block[saltBytes.length + 2] = 0;
  block[saltBytes.length + 3] = 1;

  let u = hmacSha256Bytes(pwBytes, block);
  const result = new Uint8Array(u);
  for (let i = 1; i < iterations; i++) {
    u = hmacSha256Bytes(pwBytes, u);
    for (let j = 0; j < 32; j++) {
      result[j] ^= u[j];
    }
  }
  return bytesToHex(result);
}

/**
 * WebCrypto-accelerated PBKDF2-HMAC-SHA256 with identical pure-JS fallback
 */
export async function pbkdf2Sha256Async(
  password: string,
  salt: string,
  iterations: number = 60000
): Promise<string> {
  try {
    const subtle = (globalThis as any)?.crypto?.subtle;
    if (subtle && typeof subtle.importKey === 'function' && typeof subtle.deriveBits === 'function') {
      const keyMaterial = await subtle.importKey(
        'raw',
        utf8ToBytes(password),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );
      const bits = await subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: utf8ToBytes(salt),
          iterations,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return bytesToHex(new Uint8Array(bits));
    }
  } catch (e) {}
  return pbkdf2Sha256Sync(password, salt, iterations);
}

export const PBKDF2_ITERATIONS = 60000;

export async function derivePasswordHash(userId: string, password: string): Promise<string> {
  const cleanId = userId.trim().toLowerCase();
  const salt = `MH_PBKDF2_v3::${cleanId}`;
  const hex = await pbkdf2Sha256Async(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_v3$${PBKDF2_ITERATIONS}$${hex}`;
}

export function derivePasswordHashSync(userId: string, password: string): string {
  const cleanId = userId.trim().toLowerCase();
  const salt = `MH_PBKDF2_v3::${cleanId}`;
  const hex = pbkdf2Sha256Sync(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_v3$${PBKDF2_ITERATIONS}$${hex}`;
}

export async function verifyPasswordDigest(
  userId: string,
  inputPassword: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash || !inputPassword) return false;
  const cleanId = userId.trim().toLowerCase();

  if (storedHash.startsWith('pbkdf2_v3$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const iters = Math.max(1000, parseInt(parts[1], 10) || PBKDF2_ITERATIONS);
    const expectedHex = parts[2];
    const salt = `MH_PBKDF2_v3::${cleanId}`;
    const computedHex = await pbkdf2Sha256Async(inputPassword, salt, iters);
    return constantTimeEqual(computedHex, expectedHex);
  }

  // One-time legacy migration verification (non-base64 legacy mh2_ hash only)
  if (storedHash.startsWith('mh2_')) {
    const raw = `MH_VAULT_v2::${cleanId}::${inputPassword}`;
    let h1 = 0xdeadbeef ^ raw.length;
    let h2 = 0x41c6ce57 ^ raw.length;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    const hex = (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
    const storedCore = storedHash.split('_')[1] || '';
    return constantTimeEqual(hex, storedCore);
  }

  return false;
}

export function hashPinCode(userId: string, pin: string): string {
  const cleanId = userId.trim().toLowerCase();
  return `pin_v1$${pbkdf2Sha256Sync(pin.trim(), `MH_PIN_v1::${cleanId}`, 15000)}`;
}

export function verifyPinCode(userId: string, pin: string, storedHash: string): boolean {
  if (!storedHash || !pin) return false;
  return constantTimeEqual(hashPinCode(userId, pin), storedHash);
}

/**
 * Authenticated Encryption (Encrypt-then-MAC using SHA-256 CTR keystream + HMAC-SHA256)
 * Output format: mh_enc_v1$<nonceHex32>$<cipherHex>$<macHex64>
 */
export function encryptVaultSecret(plaintext: string, passphrase: string): string {
  if (!plaintext) return '';
  const nonce = randomBytes(16);
  const encKey = sha256Bytes(utf8ToBytes(`MH_ENC_KEY_v1::${passphrase}`));
  const macKey = sha256Bytes(utf8ToBytes(`MH_MAC_KEY_v1::${passphrase}`));
  const plainBytes = utf8ToBytes(plaintext);
  const cipherBytes = new Uint8Array(plainBytes.length);

  let counter = 0;
  for (let i = 0; i < plainBytes.length; i += 32) {
    const ctrInput = new Uint8Array(16 + 4);
    ctrInput.set(nonce, 0);
    ctrInput[16] = (counter >>> 24) & 0xff;
    ctrInput[17] = (counter >>> 16) & 0xff;
    ctrInput[18] = (counter >>> 8) & 0xff;
    ctrInput[19] = counter & 0xff;
    const keystream = hmacSha256Bytes(encKey, ctrInput);
    const chunkLen = Math.min(32, plainBytes.length - i);
    for (let j = 0; j < chunkLen; j++) {
      cipherBytes[i + j] = plainBytes[i + j] ^ keystream[j];
    }
    counter++;
  }

  const macInput = new Uint8Array(nonce.length + cipherBytes.length);
  macInput.set(nonce, 0);
  macInput.set(cipherBytes, nonce.length);
  const mac = hmacSha256Bytes(macKey, macInput);

  return `mh_enc_v1$${bytesToHex(nonce)}$${bytesToHex(cipherBytes)}$${bytesToHex(mac)}`;
}

export function decryptVaultSecret(ciphertext: string, passphrase: string): string | null {
  if (!ciphertext) return '';
  if (!ciphertext.startsWith('mh_enc_v1$')) {
    return null;
  }
  try {
    const parts = ciphertext.split('$');
    if (parts.length !== 4) return null;
    const nonce = hexToBytes(parts[1]);
    const cipherBytes = hexToBytes(parts[2]);
    const expectedMacHex = parts[3];

    const encKey = sha256Bytes(utf8ToBytes(`MH_ENC_KEY_v1::${passphrase}`));
    const macKey = sha256Bytes(utf8ToBytes(`MH_MAC_KEY_v1::${passphrase}`));

    const macInput = new Uint8Array(nonce.length + cipherBytes.length);
    macInput.set(nonce, 0);
    macInput.set(cipherBytes, nonce.length);
    const actualMacHex = bytesToHex(hmacSha256Bytes(macKey, macInput));
    if (!constantTimeEqual(actualMacHex, expectedMacHex)) {
      return null;
    }

    const plainBytes = new Uint8Array(cipherBytes.length);
    let counter = 0;
    for (let i = 0; i < cipherBytes.length; i += 32) {
      const ctrInput = new Uint8Array(16 + 4);
      ctrInput.set(nonce, 0);
      ctrInput[16] = (counter >>> 24) & 0xff;
      ctrInput[17] = (counter >>> 16) & 0xff;
      ctrInput[18] = (counter >>> 8) & 0xff;
      ctrInput[19] = counter & 0xff;
      const keystream = hmacSha256Bytes(encKey, ctrInput);
      const chunkLen = Math.min(32, cipherBytes.length - i);
      for (let j = 0; j < chunkLen; j++) {
        plainBytes[i + j] = cipherBytes[i + j] ^ keystream[j];
      }
      counter++;
    }
    return bytesToUtf8(plainBytes);
  } catch (e) {
    return null;
  }
}

export function isEncryptedVaultSecret(value?: string): boolean {
  return !!value && value.startsWith('mh_enc_v1$');
}
