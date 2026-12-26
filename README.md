<img src="public/agrihub-lockup.png" alt="AgriHub" width="280">

# AgriHub

A marketplace and cold-chain desk for farm produce in Bangladesh. A farmer posts a harvest lot, a buyer orders it, a transport partner carries it cold, and an office watches over all of it. Everyone reads the same record, in English or Bangla.

[Open the site](https://agri-hub-alpha.vercel.app/)

## What it does

| Page | For | What happens there |
| :--- | :--- | :--- |
| `/` | Everyone | The demo: one order from the field to Dhaka over a 3D map you can turn (a flat one on weak devices), played by scrolling, by hand or by itself. Then a crate to pass on, the four desks on a turntable, what is on sale, and facts to try out. `/demo` leads here too |
| `/marketplace` | Buyers | Search and filter lots, open a lot, fill the cart, order, get a PDF invoice |
| `/track` | Anyone with a code | The route, each stop and its temperature |
| `/network` | Everyone | Farmers, cold stores and routes on a map |
| `/farmer`, `/buyer`, `/logistics` | Signed-in members | Their own lots, orders and loads |
| `/admin` | The office | Orders, shipments, stock, members, enquiries, reports, history, docs |
| `/docs` | Whoever the office allows | What AgriHub is and how it is built. Closed to visitors until the office opens it. |

An assistant on the public pages answers questions about lots, prices, delivery and tracking.

The site starts with **sample records and sample accounts** for a farmer, a buyer and a carrier; the console has no sample login. The sign-in page lists them; choosing one fills in the form, and “Sign in” opens it. No payment company is connected: an order records how the buyer will pay, and the money moves outside the site.

## Run it

You need Node 22.18 or newer. [Bun](https://bun.sh) works as well, and `bun.lock` is the lockfile.

```bash
npm install          # or: bun install
npm run dev          # or: bun run dev      http://localhost:3000
```

```bash
npm run build        # writes dist/
npm start            # serves dist/ and the assistant endpoint
```

This runs on its own, with sample records kept in the browser. To use a PHP server on the same machine, put `VITE_API_BASE_URL=http://localhost/agrihub/api` in `.env`, or enter the address under Settings in the console.

## Where records are kept

- **Without the PHP server** (how the public site runs): in the visitor's own browser, in IndexedDB. Two people do not see each other's changes, so this is for trying AgriHub, not for real trades.
- **With the PHP server**: the same screens send their changes to MySQL and read the shared records back. Changes made without a connection wait on the device and are sent later. If a record changed on both sides, the office chooses.

## Settings

Copy `.env.example` to `.env`. Everything is optional.

| Name | Used by | What it does |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Assistant endpoint | Lets the assistant answer open questions with a language model. Stays on the server. |
| `GEMINI_MODEL` | Assistant endpoint | Uses another model than the default |
| `VITE_API_BASE_URL` | Website, at build time | Address of the PHP `api` folder |
| `VITE_CHAT_API_URL` | Website, at build time | Address of the assistant endpoint, if not `/api/chat` |
| `VITE_BKASH_NUMBER`, `VITE_NAGAD_NUMBER`, `VITE_BANK_ACCOUNT` | Website, at build time | Where buyers send money, printed on invoices. While empty, the site tells buyers not to pay yet. |
| `VITE_ENABLE_DEMO_MODE` | Website, at build time | `false` switches the sample accounts off |
| `PORT` | `npm run dev`, `npm start` | Port, 3000 by default |
| `TRUST_PROXY` | Node and PHP | `true` only behind your own reverse proxy |

The PHP server also reads `APP_ENV`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` (or one `DATABASE_URL`), `DB_SSL_CA`, `CORS_ALLOWED_ORIGINS` and `FRONTEND_URL`.

## Deploy

**Vercel.** Import the repository. `vercel.json` holds the build command, routes, security headers and cache rules. Add `GEMINI_API_KEY` if you want the language model. If you edit the inline script in `index.html`, run `npm test`: it prints the new hash for the content security policy.

**Any Node host.** `npm run build`, then `npm start`.

### The PHP server

Needs PHP 8 with PDO MySQL, and MySQL 8 or MariaDB 10.5.

1. Create a database (`agrihub_db` by default) and import `database/schema.sql`, and `database/seed_demo_data.sql` if you want the sample records.
2. Set the database values and `CORS_ALLOWED_ORIGINS` to the exact address of the website.
3. Create the first administrator: `php scripts/reset_admin_password.php --create --email=you@example.com --name="Your Name"`
4. Check the connection: `php test_db.php`
5. Build the website with `VITE_API_BASE_URL` pointing at the `api` folder.

New farmers and carriers can sign in and edit their own details, but cannot list lots, take loads or move orders until an administrator verifies them under `/admin/users`. Until then those requests return 403 with `"code": "unverified"`.

| Endpoint | Who may call it |
| :--- | :--- |
| `auth/profile.php` | Any member, for their own details |
| `products/create.php`, `products/update.php` | Verified farmer (own lots), administrator |
| `orders/create.php` | Buyer, administrator |
| `orders/update_status.php` | Buyer, verified farmer or carrier, administrator |
| `logistics/create.php` | Verified carrier, verified farmer with goods in the order, administrator |
| `logistics/carriers.php` | Verified farmer, administrator |
| `logistics/update.php` | Verified carrier (own trips), administrator |
| `logistics/last_stop.php` | Administrator |

`/docs` lists every endpoint.

The sample accounts in the seed file share a published password. Leave that file out of a real installation.

### Publishing the docs

Edits made under `/admin/docs` stay in that browser. To show them to every visitor, choose *Who can read*, download `docs.json`, put it in `public/` and deploy again.

## Checks

```bash
npm run lint         # types
npm test             # prices, order rules, assistant, diagrams, security policy
npm run build && npm run e2e      # browser tests (needs: npx playwright install chromium)
npx tsx scripts/check-pricing.mjs # website and PHP work out the same prices (needs php)
```

## Where things are

```
src/pages/        one file per page; admin/ is the office console
src/components/   parts, grouped by the pages that use them
src/lib/          order rules, saving and sending, the assistant, the docs
src/ui/           shared controls
api/              PHP endpoints, plus chat.ts and health.ts for Node and Vercel
helpers/, config/ PHP rules, settings and database connection
database/         MySQL tables and sample records
scripts/          one-off tools
e2e/              browser tests
```

React 19, TypeScript, Vite, Tailwind CSS, Motion and Dexie on the page; PHP and MySQL behind it.

## Credits

Map outline from [Natural Earth](https://www.naturalearthdata.com/), public domain. Typefaces: Montserrat, Hind Siliguri, JetBrains Mono, all under the SIL Open Font License. Icons by [Lucide](https://lucide.dev), ISC licence. Photographs are under Creative Commons licences; `src/data/photos.ts` and the `/credits` page name each photographer. A lot without its own picture shows the crop photo in `public/photos/crops/`.
