# SSI Studios

Internal workspace for the SS Innovations team: training-certificate management and in-browser file conversion.

Built with Next.js 16 (App Router), React 19, Tailwind CSS v4 and TypeScript. The UI follows the SS Innovations design language shared with SSi Events (Figtree, indigo accent, gradient pill buttons).

## Modules

| Route | What it does |
| --- | --- |
| `/login` | Sign in with a team account |
| `/dashboard` | Live certificate stats, recent records, top hospitals, quick actions |
| `/certificates` | Search, filter, add, edit, delete, Excel upload, PDF generation, ZIP/Excel export |
| `/converter` | One converter with **Image**, **Video/Audio** and **Documents** tabs (`?tab=image\|video\|docs`); runs entirely in the browser |
| `/user-profile` | Account details and tool access |

## Accounts

Login does **not** use the database. Accounts are defined in `lib/users.ts` with bcrypt-hashed passwords (users: `puneet`, `reena`, `naveen`). To add a user or change a password:

```bash
node -e "console.log(require('bcryptjs').hashSync('new-password', 10))"
```

and paste the hash into `lib/users.ts`.

Sessions are HMAC-signed, HTTP-only cookies (7 days). `proxy.ts` protects every page and every `/api/*` route except `/login` and `/api/auth/login`.

## Environment

Copy `.env.example` to `.env.local`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `AUTH_SECRET` | optional | Overrides the built-in key that signs session cookies (set a long random string in production). |
| `MONGODB_URI` | yes | Certificate records |

## Development

```bash
npm install
npm run dev     # http://localhost:3000
npm run build && npm start
```

## Structure

```
app/
  (auth)/login/          login page
  dashboard/             dashboard (server component, queries MongoDB)
  certificates/          certificates page
  converter/             unified converter
  user-profile/          profile
  api/auth/*             login / logout / me
  api/certificates/*     CRUD
  api/upload             Excel bulk import
  api/analytics/stats    certificate stats
components/
  ui/                    design-system primitives (Button, Input, Card, Dialog, Tabs, Dropzone…)
  layout/                AppShell (sidebar + mobile drawer), nav, providers
  Certificates/          certificate feature
  Converter/             converter feature
lib/                     auth, users, db connection, utils
models/                  Mongoose models
proxy.ts                 route protection
```
