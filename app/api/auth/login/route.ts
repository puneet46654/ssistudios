import { NextResponse, type NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { findAccount } from '@/lib/users';
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let body: { username?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: 'Invalid request body.' }, { status: 400 });
  }

  const username = body.username?.trim() ?? '';
  const password = body.password ?? '';
  if (!username || !password) {
    return NextResponse.json({ message: 'Username and password are required.' }, { status: 400 });
  }

  const account = findAccount(username);
  const ok = account ? await bcrypt.compare(password, account.passwordHash) : false;
  if (!account || !ok) {
    return NextResponse.json({ message: 'Invalid username or password.' }, { status: 401 });
  }

  const user = { id: account.id, username: account.username, access: account.access };
  const res = NextResponse.json({ user });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(user), sessionCookieOptions(req));
  return res;
}
