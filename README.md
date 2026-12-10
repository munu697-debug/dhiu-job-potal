# React + TypeScript + Vite

## DHIU Career Connect — Phase 2 setup

The public pages use demonstration listings. Authentication uses Supabase when configured.

1. Run `pnpm install` (the `@supabase/supabase-js` package must be available from npm).
2. Create a Supabase project. Review and apply `supabase/migrations/20261209000100_phase2_auth.sql` to that project **before** enabling registration. The migration needs Supabase's `auth.users`; it does not run on standalone PostgreSQL. Apply it to the same project whose URL is in `.env`. It also creates profiles for eligible test accounts registered before the migration.
3. In Supabase Auth's Email provider settings, turn off **Confirm email** for immediate registration. Add `http://localhost:5173/reset-password` to Auth redirect URLs; add the corresponding production URL when deployed. Set the Site URL to your actual site URL. Password reset still needs a working email provider.
4. Copy `.env.example` to `.env.local`, then fill in the project URL and **publishable** key. Never put the secret or service-role key into Vite variables.
5. Run `pnpm dev`, register and check that you are signed in immediately, refresh the page, sign out and sign back in, and test password reset. Check that registration created a `profiles` row and one `user_roles` row. Do not grant admin through the public registration form.

The initial category is selected at registration and stored by a database trigger. It cannot be edited through the browser or by updating Auth user metadata later. Choosing a category alone does not verify a user. The Phase 2 migration contains only its two auth-backed tables. If the target project already contains either table, reconcile its schema before applying this migration.

## Phase 3: manual DHIU verification

Review and apply `supabase/migrations/20261209150000_phase3_verification.sql` **after** the Phase 2 migration in the same Supabase project. It adds `hudawi_profiles`, `student_profiles`, `verification_records`, private RLS policies, and server-checked submission/review functions. No DHIU records API or authorised file has been supplied, so administrators must compare submitted IDs with their official records themselves. Do not approve a request solely because an ID looks valid. Document uploads belong to Phase 7.

Hudawis use `/hudawi/profile`; IDSEP (degree) students use `/student/profile`; PG students use `/pg/profile`. The latest request and review history appear there. A rejected applicant can correct details and resubmit. A pending or approved applicant cannot submit another request. The administrator queue is `/secure-admin/verifications` and is protected by a database role check, not just its route.

To set up the **first** DHIU administrator, an authorised database operator should first register a dedicated account through the normal registration page. Then, after confirming its email and UUID in Supabase Auth, change exactly that account's role in the SQL Editor using the verified UUID:

```sql
update public.user_roles
set role = 'admin'
where user_id = '<verified-admin-user-uuid>'::uuid;
```

Do not expose an admin registration option or run this for an applicant's account. The app never assigns `admin` from sign-up metadata. Log out and back in as that account, then open the review page. The initial admin provision is a trusted operator action; audit logging of broader administrator actions comes in a later phase.

Verification checklist after applying the migration: submit one request as each student/graduate category; check pending state and history; approve and reject using the admin account; ensure rejected applicants can resubmit; confirm a non-admin cannot call `review_dhiu_verification`; confirm direct client writes to profile verification status and role tables are denied. Application submission starts in Phase 6, where eligibility will also be checked on the server.

Local PostgreSQL 18 is useful for separate schema design, but this migration depends on Supabase Auth and RLS. No database migration has been executed by this project setup.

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
