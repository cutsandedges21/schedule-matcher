// supabase/functions/deliver-notifications/webpush.ts
//
// Sends one Web Push message: encrypted so only the browser that subscribed
// can read it (RFC 8291), signed so push services know who is asking (RFC
// 8292). The same steps Land takes in src-tauri/src/remote/push.rs, written
// against WebCrypto so it needs no package and Vitest can run it as it is
// (src/features/notifications/__tests__/webpush.test.ts).

export interface Subscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface VapidKeys {
  /** Both base64url: a 65-byte point and a 32-byte number, as every Web Push tool prints them. */
  publicKey: string;
  privateKey: string;
  /** mailto: or https:, where a push service can reach whoever runs this. */
  subject: string;
}

export interface SendOptions {
  /** How long the push service keeps it for a phone that is off. */
  ttlSeconds: number;
  urgency: 'high' | 'normal';
}

const EC = { name: 'ECDH', namedCurve: 'P-256' };
const utf8 = new TextEncoder();
/** One record holds the whole message, so its size only has to be big enough. */
const RECORD_SIZE = 4096;

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** WebCrypto takes a bare private number only with its public point beside it. */
function privateJwk(publicKey: Uint8Array, privateKey: string): JsonWebKey {
  return {
    kty: 'EC',
    crv: 'P-256',
    d: privateKey,
    x: toBase64Url(publicKey.slice(1, 33)),
    y: toBase64Url(publicKey.slice(33, 65)),
  };
}

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** `fixed` is for the test vector in RFC 8291. Reusing either in real life would give the message away. */
export async function encrypt(
  subscription: Subscription,
  message: string,
  fixed?: { publicKey: string; privateKey: string; salt: string }
): Promise<Uint8Array> {
  const theirs = fromBase64Url(subscription.p256dh);
  const theirKey = await crypto.subtle.importKey('raw', theirs, EC, false, []);

  let ours: Uint8Array;
  let ourKey: CryptoKey;
  if (fixed) {
    ours = fromBase64Url(fixed.publicKey);
    ourKey = await crypto.subtle.importKey('jwk', privateJwk(ours, fixed.privateKey), EC, false, ['deriveBits']);
  } else {
    const pair = (await crypto.subtle.generateKey(EC, false, ['deriveBits'])) as CryptoKeyPair;
    ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
    ourKey = pair.privateKey;
  }
  const salt = fixed ? fromBase64Url(fixed.salt) : crypto.getRandomValues(new Uint8Array(16));

  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, ourKey, 256));
  const secret = await hkdf(fromBase64Url(subscription.auth), shared, join(utf8.encode('WebPush: info\0'), theirs, ours), 32);
  const contentKey = await hkdf(salt, secret, utf8.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, secret, utf8.encode('Content-Encoding: nonce\0'), 12);

  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  // The 2 marks the last record.
  const plain = join(utf8.encode(message), new Uint8Array([2]));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));

  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, RECORD_SIZE);
  return join(salt, size, new Uint8Array([ours.length]), ours, sealed);
}

/** The signed note that says who is sending. Good for one push service, for half a day. */
export async function authorization(endpoint: string, keys: VapidKeys, now = Date.now()): Promise<string> {
  const part = (value: unknown) => toBase64Url(utf8.encode(JSON.stringify(value)));
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 60 * 60,
    sub: keys.subject,
  })}`;
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256' };
  const jwk = privateJwk(fromBase64Url(keys.publicKey), keys.privateKey);
  const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8.encode(unsigned));
  return `vapid t=${unsigned}.${toBase64Url(new Uint8Array(signature))}, k=${keys.publicKey}`;
}

/** The push service's status. 201 is accepted; 404 and 410 mean the browser is gone for good. */
export async function sendPush(
  subscription: Subscription,
  message: string,
  keys: VapidKeys,
  { ttlSeconds, urgency }: SendOptions
): Promise<number> {
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await authorization(subscription.endpoint, keys),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: urgency,
    },
    body: await encrypt(subscription, message),
    // The addresses are checked when they are stored. Following a redirect would step around that.
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });
  await response.body?.cancel();
  return response.status;
}
