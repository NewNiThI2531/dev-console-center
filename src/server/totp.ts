import crypto from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW = 1; // accept current step ±1 (±30s clock skew)

export function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

export function buildOtpAuthUri(
  username: string,
  secret: string,
  issuer = "DevConsole"
): string {
  const label = encodeURIComponent(`${issuer}:${username}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function computeTotpAtStep(secretBase32: string, step: number): string {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(step / 0x100000000);
  const low = step >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, "0");
}

/**
 * Verifies a 6-digit TOTP token against RFC 6238 with replay protection.
 * Returns the matched time step (> 0) if valid, or null if invalid or replayed.
 */
export function verifyTotpCode(
  secretBase32: string,
  rawCode: string,
  lastUsedStep = 0,
  nowMs = Date.now()
): { valid: boolean; step: number } {
  const code = rawCode.replace(/\s|-/g, "");
  if (!/^\d{6}$/.test(code)) {
    return { valid: false, step: 0 };
  }

  const currentStep = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  const candidateBuf = Buffer.from(code, "utf8");

  for (let delta = -TOTP_WINDOW; delta <= TOTP_WINDOW; delta++) {
    const step = currentStep + delta;
    if (step <= 0 || step <= lastUsedStep) continue;
    const expected = computeTotpAtStep(secretBase32, step);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
      return { valid: true, step };
    }
  }

  return { valid: false, step: 0 };
}

// ---------- AES-256-GCM Secret Encryption ----------

function deriveKey(authSecret: string): Buffer {
  return crypto.createHash("sha256").update(`totp-enc:${authSecret}`).digest();
}

export function encryptSecret(plaintext: string, authSecret: string): string {
  const key = deriveKey(authSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(ciphertext: string, authSecret: string): string {
  const parts = ciphertext.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(authSecret);
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

// ---------- One-Time Recovery Codes ----------

export function generateRecoveryCodes(count = 8): {
  plaintext: string[];
  hashes: string[];
} {
  const plaintext: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(4).toString("hex").toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plaintext.push(formatted);
    hashes.push(hashRecoveryCode(formatted));
  }
  return { plaintext, hashes };
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(`rc:${normalized}`).digest("hex");
}

export function consumeRecoveryCode(
  hashes: string[],
  candidate: string
): { matched: boolean; remaining: string[] } {
  const target = hashRecoveryCode(candidate);
  const targetBuf = Buffer.from(target, "utf8");
  let matchIndex = -1;

  for (let i = 0; i < hashes.length; i++) {
    const hBuf = Buffer.from(hashes[i], "utf8");
    if (
      hBuf.length === targetBuf.length &&
      crypto.timingSafeEqual(hBuf, targetBuf)
    ) {
      matchIndex = i;
      break;
    }
  }

  if (matchIndex === -1) {
    return { matched: false, remaining: hashes };
  }
  const remaining = hashes.filter((_, idx) => idx !== matchIndex);
  return { matched: true, remaining };
}
