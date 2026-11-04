// Stateless signed-cookie sessions (HMAC-SHA256 via Web Crypto).
// Works in both the Node.js runtime and the proxy.

export const SESSION_COOKIE = 'ssi_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days (seconds)

export interface UserAccess {
  dashboard?: boolean;
  certificateEditor?: boolean;
  settings?: boolean;
  [key: string]: boolean | undefined;
}

export interface SessionUser {
  id: string;
  username: string;
  access: UserAccess;
}

interface SessionPayload extends SessionUser {
  exp: number; // unix seconds
}

// Login works with no environment setup: sessions are signed with this built-in key.
// Set AUTH_SECRET in the environment to override it (recommended for production).
const BUILT_IN_SECRET = 'ssi-studios::7f3c9a1e4b8d2f6a0c5e9b3d7a1f4c8e2b6d0a9f3e7c1b5d8a2f6e0c4b9d3a7';

let warned = false;
function getSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === 'production' && !warned) {
    warned = true;
    console.warn('[auth] AUTH_SECRET is not set — using the built-in key. Set AUTH_SECRET in production (see README).');
  }
  return s || BUILT_IN_SECRET;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmac(data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(getSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data)));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  const payload: SessionPayload = { ...user, exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = toBase64Url(await hmac(body));
  return `${body}.${sig}`;
}

/** Verifies a token and returns the user plus its expiry (unix seconds). */
export async function readSessionToken(token: string | undefined | null): Promise<{ user: SessionUser; exp: number } | null> {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const expected = await hmac(body);
    if (!timingSafeEqual(expected, fromBase64Url(sig))) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return { user: { id: payload.id, username: payload.username, access: payload.access ?? {} }, exp: payload.exp };
  } catch {
    return null;
  }
}

export async function verifySessionToken(token: string | undefined | null): Promise<SessionUser | null> {
  return (await readSessionToken(token))?.user ?? null;
}

/**
 * Sliding session: any activity renews the 7-day window (at most once an hour),
 * so users stay signed in day after day and are only asked to log in again
 * after a full week without using the app.
 */
export const SESSION_REFRESH_AFTER = 60 * 60; // seconds
export function sessionNeedsRefresh(exp: number) {
  return exp - Math.floor(Date.now() / 1000) < SESSION_MAX_AGE - SESSION_REFRESH_AFTER;
}

/** Read the session in a Route Handler / Server Component. */
export async function getSession(): Promise<SessionUser | null> {
  const { cookies } = await import('next/headers');
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

/**
 * Cookie options for the session. `Secure` follows the actual connection (incl. behind a
 * reverse proxy via x-forwarded-proto), so login works on HTTPS and on plain-HTTP servers.
 * Set COOKIE_SECURE=true|false to force it.
 */
export function sessionCookieOptions(req: { headers: Headers; nextUrl: { protocol: string } }) {
  const forced = process.env.COOKIE_SECURE;
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.nextUrl.protocol.replace(':', '');
  return {
    httpOnly: true,
    secure: forced === 'true' ? true : forced === 'false' ? false : proto === 'https',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE,
  };
}
