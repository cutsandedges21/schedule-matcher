import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  authorization,
  encrypt,
  fromBase64Url,
  sendPush,
  toBase64Url,
} from '../../../../supabase/functions/deliver-notifications/webpush';

afterEach(() => vi.unstubAllGlobals());

const subscriber = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};

async function serverKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const publicKey = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  return { verify: pair.publicKey, keys: { publicKey, privateKey: d!, subject: 'mailto:hi@example.test' } };
}

describe('encrypt', () => {
  it('matches the worked example in RFC 8291, section 5', async () => {
    const body = await encrypt(subscriber, 'When I grow up, I want to be a watermelon', {
      privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
      publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
      salt: 'DGv6ra1nlYgDCS1FRnbzlw',
    });
    expect(toBase64Url(body)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
    );
  });

  it('never repeats itself', async () => {
    const [a, b] = await Promise.all([encrypt(subscriber, 'same'), encrypt(subscriber, 'same')]);
    expect(toBase64Url(a)).not.toBe(toBase64Url(b));
  });
});

describe('authorization', () => {
  it('is signed for that push service, by us, for twelve hours', async () => {
    const { verify, keys } = await serverKeys();
    const now = Date.parse('2027-02-02T15:00:00Z');
    const header = await authorization(subscriber.endpoint, keys, now);
    const [, token, k] = /^vapid t=(\S+), k=(\S+)$/.exec(header)!;
    expect(k).toBe(keys.publicKey);

    const [head, claims, signature] = token.split('.');
    const read = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64Url(part)));
    expect(read(head)).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(read(claims)).toEqual({ aud: 'https://fcm.googleapis.com', exp: now / 1000 + 43_200, sub: keys.subject });
    const genuine = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verify,
      fromBase64Url(signature),
      new TextEncoder().encode(`${head}.${claims}`)
    );
    expect(genuine).toBe(true);
  });
});

describe('sendPush', () => {
  it('posts one encrypted message and reports the status', async () => {
    const { keys } = await serverKeys();
    const fetched = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 410 }));
    vi.stubGlobal('fetch', fetched);
    expect(await sendPush(subscriber, 'secret words', keys, { ttlSeconds: 60, urgency: 'high' })).toBe(410);

    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe(subscriber.endpoint);
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(init.headers).toMatchObject({ 'Content-Encoding': 'aes128gcm', TTL: '60', Urgency: 'high' });
    expect(new TextDecoder('latin1').decode(init.body as Uint8Array)).not.toContain('secret');
  });
});
