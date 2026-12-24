# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

## Backend setup (Phase 1)

The owner portal uses the existing PostgreSQL database and a server-side owner account. It does not contain a default owner password.

1. Create a PostgreSQL database named `gymtym` (or update the database settings below).
2. Copy `backend/.env.example` to `backend/.env` and set `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, and `DB_NAME`.
3. Set `OWNER_EMAIL` and a strong `OWNER_PASSWORD`. On the first backend startup, GymTym creates the owner record and stores an Argon2 password hash.
4. Generate a unique JWT secret with `python -c "import secrets; print(secrets.token_urlsafe(48))"` and put it in `JWT_SECRET_KEY`.
5. Install and start the backend from the `backend` directory:

   ```powershell
   cd backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn main:app --reload
   ```

6. In a second terminal, install and start the frontend from the project root:

   ```powershell
   npm ci
   npm run dev
   ```

Open `/admin` to sign in and `/owner` to access the protected owner dashboard. The owner session is held in an HttpOnly, SameSite=Strict cookie; the browser cannot read the JWT. For HTTPS production deployments, set `COOKIE_SECURE=true` and update `CORS_ORIGINS` to the exact frontend origin.

The public member registration endpoint remains available. Owner directory, dashboard, member-management and membership-plan endpoints require a valid owner session.

## Owner management portal (Phase 2)

The owner dashboard now supports database-backed member and membership-plan management:

- Dashboard counts for total, active, expired, pending, paid and unpaid members, plus plan breakdown.
- Search and filter members; view profiles; add and edit member records; update membership/payment status.
- Deactivate members without deleting their historical database rows.
- Create and edit membership plans, set optional prices and durations, activate/deactivate plans, and view enrolled members.
- All owner management routes require the authenticated owner session.

The Phase 2 schema update is additive. Startup creates the new `membership_plans` table and adds `members.is_active` to an existing PostgreSQL `members` table when it is missing; existing member rows are retained. Back up the database before deploying any schema change.

Monthly revenue is calculated from recorded payment transactions; the payment ledger and receipt workflows are described in Phase 5 below.

Optional frontend API override: set `VITE_API_URL` to the backend origin (for example `http://localhost:8000`).
Optional database URL: set `DATABASE_URL` instead of the individual `DB_*` settings. The default remains PostgreSQL via `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, and `DB_NAME`.


## Member portal (Phase 3)

- Public registration now requires the member to create a password (minimum 10 characters); the backend stores only an Argon2 password hash.
- Members sign in at `/member/login` using their generated Member ID and password. The member session uses a separate HttpOnly cookie from the owner session.
- `/member` displays the authenticated member's own profile, current plan/status, membership dates when recorded, and attendance records. Members can update permitted profile fields and change their password.
- Member APIs identify the account from the verified server-side session; they do not accept a member ID from the browser to select a profile. Owner endpoints remain separate and owner-protected.
- Owner-created members can have their login activated from Owner Dashboard → Members → View profile → Member login access by setting a temporary password (share it privately; the member can change it after signing in).
- Legacy member rows are preserved. On startup, additive columns are added for password hash and optional membership dates. The `attendance` table is created without deleting existing data. Existing members created before Phase 3 have no password until the owner sets one.
- Attendance history is empty until check-ins are recorded. Membership dates and subscription history remain unavailable for older records unless entered; subscription history and renewal logic are implemented in Phase 4.

Member API routes: `POST /api/member/login`, `GET /api/member/me`, `PUT /api/member/me`, `POST /api/member/change-password`, `GET /api/member/attendance`, and `POST /api/member/logout`.

## Membership subscription and renewal system (Phase 4)

- Membership plan duration is used to calculate the subscription expiry date. The duration must be configured on a plan before it can be assigned.
- Owners can assign a plan to a member from Members → View profile → Membership subscription.
- Owners can renew an existing membership. A renewal starts on the day after the latest expiry date when the membership is still valid; otherwise it starts today. The owner can select a different plan for the renewal.
- Every assignment and renewal creates a separate `membership_subscriptions` record with a snapshot of plan name, price, duration, start date and expiry date. Earlier history is retained if a plan is later renamed or edited.
- Owner Dashboard → Subscriptions lists recent subscription records and shows active, upcoming and expired status. The overview includes a count of memberships expiring within seven days.
- The member portal displays membership validity and the member's subscription history. Members can only retrieve history for the account identified by their member session.
- Membership status is recalculated from the saved membership dates when the owner dashboard/member profile is loaded. Future-dated subscriptions are marked Upcoming in history and Pending on the member record until their start date.
- Subscription creation sets the member payment flag to Unpaid. At the Phase 4 milestone, payment collection and receipts were not yet available; they are now implemented in Phase 5 below.

The `membership_subscriptions` table is created additively by SQLAlchemy at startup. Existing members and previous tables are retained. Existing member records without a subscription history remain unchanged until the owner assigns a plan. Back up the database before deploying schema changes.

Subscription API routes include `POST /api/owner/members/{member_id}/subscriptions`, `POST /api/owner/members/{member_id}/subscriptions/renew`, `GET /api/owner/members/{member_id}/subscriptions`, `GET /api/owner/subscriptions`, and the authenticated member route `GET /api/member/subscriptions`.

## Payment management and receipts (Phase 5)

- Owners can record actual payments against a member's specific subscription using Cash, UPI, Card, Bank Transfer or Other.
- Payment entries store the amount, method, optional transaction reference and notes, plus a server-generated paid timestamp. Member payment status is derived as Unpaid, Partially Paid or Paid from the latest subscription ledger; it is no longer manually edited in the member form. Each entry receives a receipt number in the format `GYM-PAY-000001`.
- Owners can review payment transactions, open receipt details and print a receipt from the Payments workspace. A payment can be partial; the API rejects amounts that exceed a subscription's remaining balance when the plan has a configured price.
- The owner dashboard's monthly revenue now sums recorded paid transactions for the current calendar month. The Payments workspace also reports lifetime collected amount, outstanding balances for each member's latest priced subscription, and transaction count.
- Members can view their own payment history and receipt numbers in the Member Portal. The member payment endpoint uses the authenticated member session and cannot retrieve another member's transactions.
- This phase records offline/manual collections. It does not connect to a bank, UPI provider, card processor or payment gateway, and does not charge customers automatically. Only money actually received should be entered by the owner.
- Legacy Paid/Unpaid flags from earlier phases are retained, but they do not contribute to revenue unless a transaction is entered in the new payment ledger. New member payment status is derived from the latest subscription ledger.
- Payment transaction records are retained and there is no delete/edit endpoint, preserving an auditable history. The `payment_transactions` table is created additively; existing data is retained. Back up the database before deploying schema changes.

Payment API routes: `POST /api/owner/members/{member_id}/payments`, `GET /api/owner/payments`, `GET /api/owner/payment-summary`, and authenticated `GET /api/member/payments`.
