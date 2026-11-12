# SSI Studios

Internal workspace for the SS Innovations team: training-certificate management and in-browser file conversion.

Built with Next.js 16 (App Router), React 19, Tailwind CSS v4 and TypeScript. The UI follows the SS Innovations design language shared with SSi Events (Figtree, indigo accent, gradient pill buttons).

## Modules

| Route | What it does |
| --- | --- |
| `/login` | Sign in with a team account |
| `/dashboard` | Live certificate stats, recent records, top hospitals, quick actions |
| `/certificates` | Search, filter, add, edit, delete, Excel upload, PDF generation (one PDF per certificate), Excel export |
| `/converter` | One converter with **Image**, **Video/Audio** and **Documents** tabs (`?tab=image\|video\|docs`); runs entirely in the browser |
| `/qr-code` | Paste any link, get a QR code; download PNG/SVG or copy; colours, size, damage tolerance |
| `/user-profile` | Account details and tool access |

## Accounts

Login does **not** use the database. Accounts are defined in `lib/users.ts` with bcrypt-hashed passwords (users: `puneet`, `reena`, `naveen`, `rohan`). To add a user or change a password:

```bash
node -e "console.log(require('bcryptjs').hashSync('new-password', 10))"
```

and paste the hash into `lib/users.ts`.

Sessions are HMAC-signed, HTTP-only cookies (7 days). `proxy.ts` protects every page and every `/api/*` route except `/login` and `/api/auth/login`.

## Environment

Template: `.env.example`. Real values live in `.env.local` (development) and `.env.production` (server). Both are git-ignored and must never be committed.

| Variable | Required | Purpose |
| --- | --- | --- |
| `AUTH_SECRET` | yes in production | Long random string that signs session cookies. Changing it signs everyone out. |
| `MONGODB_URI` | yes | MongoDB connection for certificate records (include the db name, `/ssistudios`). |
| `COOKIE_SECURE` | no | Force the cookie `Secure` flag. Default is automatic: secure on HTTPS, still works on plain HTTP. |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

## Development

```bash
npm install
npm run dev     # http://localhost:3000
```

## Deploying

**Vercel / Netlify / Render:** import the GitHub repo, then add `AUTH_SECRET` and `MONGODB_URI` under the project's Environment Variables (copy the values from your local `.env.production`). Build command `npm run build`, start command `npm start`.

**Your own server (VPS):** requires Node.js 20+.

```bash
git clone <repo> && cd ssitudios
# copy your .env.production to the server (scp/SFTP) into this folder
npm ci
npm run build
npm start          # serves on port 3000 (PORT=8080 npm start to change)
```

Keep it running with `pm2 start npm --name ssi-studios -- start` and put Nginx/Caddy in front for HTTPS.

**MongoDB Atlas:** under Network Access, allow your server's IP (or `0.0.0.0/0` for hosts like Vercel with dynamic IPs).

**Video converter:** the `/converter` page sends COOP/COEP headers (set in `next.config.ts`) for faster multi-threaded video. If a proxy strips them it still works, just single-threaded.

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
