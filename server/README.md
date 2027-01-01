# Canvas — AI Content Studio

Canvas is a responsive marketing workspace built with a vanilla HTML/CSS/JavaScript frontend and a Node.js/Express API. MongoDB stores accounts and workspace data; Gemini powers content and campaign generation.

## Requirements

- Node.js 20 or later
- MongoDB (local or Atlas)
- A Gemini API key for AI features
- AWS S3 credentials only if using media uploads
- Upstash Redis is optional; generation caching is disabled when its REST credentials are absent

## Run locally

```powershell
cd server
Copy-Item .env.example .env
# Add your Gemini key. Set ADMIN_EMAILS to your email before registering an admin account.
npm install
npm run dev
```

## Project structure

```text
server/ (backend)
  src/
    models/
    routes/
    services/
    utils/
  test/
  .env
  package.json
frontend/
  admin/
    admin.css
    admin.js
  app.js
  index.html
  styles.css
```

The backend owns the API, authentication, database models, and business logic. The frontend contains the public single-page app; admin-specific behavior and styles live under `frontend/admin/`. Admin API authorization remains enforced by the backend.

By default, the app is served at `http://localhost:8080`. Set `PORT` in `.env` to use another port. Open the root URL to register or sign in. Passwords must be at least 10 characters.

`ADMIN_EMAILS` is a comma-separated allowlist. Register using an allowlisted email to get administrator access. If the account already exists, add the email to `.env`, restart the server, then sign out and sign back in to refresh the role. Do not make the first public signup an admin.

Keep `.env` local. Do not place API keys in frontend code or commit `.env`. `npm start` starts the app with production cookie settings; production traffic must use HTTPS.

## Features

- **Overview:** lifetime and monthly content totals, templates, brand profiles, and recent work.
- **AI content studio:** create blogs, captions, ads, or emails with platform, audience, goal, keywords, CTA, tone, sentiment, length, brand voice, and 1–3 variations.
- **Writing assistant:** improve, expand, shorten, rewrite, or translate all or selected draft text.
- **SEO analyzer:** heuristic checks for target phrase placement/density, title and meta-description lengths, headings, content length, and readability. It does not guarantee search rankings.
- **Social preview:** text-only Instagram, Facebook, LinkedIn, and X mockups; it does not publish to those services.
- **Export:** download `.txt`, PDF, or DOCX drafts.
- **Content library:** search, filter, paginate, reopen, edit, copy, and delete saved content.
- **Marketing calendar:** generate and save a 30-day campaign plan; mark daily items planned, in progress, or published.
- **Templates and brand voice:** manage reusable briefs and profiles per account.
- **Plans and usage:** Free, Pro, and Business monthly generation allowances. Defaults are 20, 300, and 1,500 AI actions per month. Assistant requests and campaign plans count toward usage.
- **Manual UPI plans:** an admin configures the UPI ID, payee, QR, quotas, and INR prices. A user pays in their UPI app and submits the UTR/reference. The plan stays unchanged until an admin verifies the payment and approves it. There is no Razorpay integration, automatic payment, or auto-renewal. Approved periods last 30 days.
- **Admin dashboard:** usage overview, account search, UPI/plan settings, and manual payment review.
- **Private account data:** generated content, templates, campaigns, billing records, and brand profiles are scoped to the signed-in user.

## API overview

All routes below require a session cookie except `/health`, `/api/auth/register`, `/api/auth/login`, and `/api/auth/logout`. `/api/admin/*` additionally requires an allowlisted admin.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check |
| `POST` | `/api/auth/register` | Register and sign in |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET`, `PATCH` | `/api/auth/me`, `/api/auth/profile` | Current account and profile |
| `POST` | `/api/generate` | Generate and save content |
| `POST` | `/api/assistant` | AI writing edits |
| `POST` | `/api/export/pdf`, `/api/export/docx` | Export a draft |
| `GET`, `POST`, `GET`, `PATCH`, `DELETE` | `/api/campaigns` and `/api/campaigns/:id` | Manage 30-day campaigns |
| `GET` | `/api/dashboard`, `/api/content` | Dashboard and library |
| `GET`, `PATCH`, `DELETE` | `/api/content/:id` | Read, edit, or delete saved content |
| `GET`, `POST`, `PUT`, `DELETE` | `/api/templates`, `/api/brands` | Manage templates and brand profiles |
| `GET`, `POST` | `/api/billing/plans`, `/api/billing/request` | Plan details and UPI payment request |
| `GET` | `/api/billing/me` | Current plan, usage, and billing history |
| `GET`, `PUT` | `/api/admin/payment-settings` | Admin UPI/plan configuration |
| `GET`, `PATCH` | `/api/admin/overview`, `/api/admin/billing/:id` | Admin overview and payment review |
| `GET` | `/api/admin/users` | Search accounts |
| `POST` | `/api/media` | Upload a configured S3 image |

The API validates inputs with Zod and rate-limits account and AI endpoints. Session tokens are random, stored as hashes in MongoDB, and sent in HttpOnly, SameSite cookies.

## Configuration and notes

- If MongoDB cannot be reached, check `MONGODB_URI`.
- If AI features fail, check `GEMINI_API_KEY` and restart the API after changing `.env`.
- UPI, payee, pricing, and quotas are configured in the admin dashboard after an allowlisted admin signs in.
- Media uploads require valid S3 region, bucket, and credentials; only PNG, JPEG, and WebP files up to 4 MB are accepted. Objects are private and returned links expire after one hour.
- Redis is optional. Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to enable generation caching.
- Content created before account support has no owner and is not included in newly registered accounts’ libraries.
