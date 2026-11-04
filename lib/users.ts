import type { SessionUser } from './auth';

// Fixed team accounts (no database). Passwords are stored as bcrypt hashes.
// To add or change a user, generate a hash with:
//   node -e "console.log(require('bcryptjs').hashSync('newpassword', 10))"
const FULL_ACCESS = { dashboard: true, certificateEditor: true, settings: true };

interface AccountRecord extends SessionUser {
  passwordHash: string;
}

export const ACCOUNTS: AccountRecord[] = [
  {
    id: 'puneet',
    username: 'puneet',
    access: FULL_ACCESS,
    passwordHash: '$2b$10$S9Dxd7P6jMP5vlw5yeZQiuZsUDt54rNGKeutDtos3WWW1Dgd/9tiW',
  },
  {
    id: 'reena',
    username: 'reena',
    access: FULL_ACCESS,
    passwordHash: '$2b$10$FbCfYAc6kgOmgjNcGoKl2ejkay/9JYO3AEgAgN0UARw/80mHEdNB.',
  },
  {
    id: 'naveen',
    username: 'naveen',
    access: FULL_ACCESS,
    passwordHash: '$2b$10$e2ElORVCU3vQSnWVy.RF1eZ0HbXmwRQk1ywy2RKHLbvx4KX7S7IEm',
  },
  {
    id: 'rohan',
    username: 'rohan',
    access: FULL_ACCESS,
    passwordHash: '$2b$10$RvDkL6ClMvbEXURuPTclTOz3oZtWvpdx1feFcZfZtG/J3wiUmc1di',
  },
];

export function findAccount(username: string) {
  const u = username.trim().toLowerCase();
  return ACCOUNTS.find((a) => a.username === u) ?? null;
}
