# Digital Trust Platform

A navigable Postel prototype hub linking 22 screens: nine customer screens, five operational console screens, five storefront screens, two simulated external Postel systems (V-06 access, V-07 payment) and one developer portal.

## Run & Operate

- Install dependencies with `pnpm install --frozen-lockfile`.
- Start the existing managed workflows in Replit:
  - `artifacts/dtp-portal: web` — React portal at `/` (port 21197).
  - `artifacts/api-server: API Server` — Express API at `/api` (port 8080).
  - `artifacts/mockup-sandbox: Component Preview Server` — canvas preview at `/__mockup` (port 8081).
- Managed workflows supply `PORT` and `BASE_PATH`; use them rather than starting duplicate servers.
- `pnpm run typecheck` — full typecheck across all packages
- `BASE_PATH=/ PORT=21197 pnpm --filter @workspace/dtp-portal run build` — build the portal
- `pnpm --filter @workspace/api-server run build` — build the API
- `BASE_PATH=/__mockup PORT=8081 pnpm --filter @workspace/mockup-sandbox run build` — build the canvas preview
- The root build script runs all packages with the same environment; prefer the per-service build commands above for their distinct base paths.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- No secrets or external services are required for the current prototype. `DATABASE_URL` is required only if using the dormant database package or its schema tools; no database tables or business API routes are implemented.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/dtp-portal/src/App.tsx` — routes: `/` opens the V-01 storefront (site home page), `/accesso` demo login (`src/pages/login.tsx`), `/workspace` searchable screen catalog (`src/pages/workspace.tsx`, session required).
- `artifacts/dtp-portal/public/mockups/dtp-auth.js` + `dtp-auth.css` — shared demo login/session/guard module and its styles.
- `artifacts/dtp-portal/public/mockups/dtp-modifiche.js` — shared offer-modification requests of the sample customer (start, legal representative approval with evidence, signature, automatic signature verification; no Postel countersignature), kept in `localStorage` `dtp-demo-modifiche` and used by H, M5, U, N, O2 and O5.
- `artifacts/dtp-portal/public/mockups/dtp-subentro.js` — legal representative change of the sample customer (invitation from U-02, request in V-03, digital-signature and company-registry outcomes and sales approval in O2-07), kept in `localStorage` `dtp-demo-subentro`. The login's “Ripristina dati demo” button clears modification requests, the legal representative change, the delegates appointed in U the configuration and discount codes (`dtp-demo-config-codes`, `dtp-demo-discount-codes`), the V-02 draft and the simulated account.
- `artifacts/dtp-portal/public/mockups/dtp-deleghe.js` — delegates of the sample customer, possibly more than one per delegation type, with a single legal representative: appointments with pending invitation, resend and cancel from U-02 (hierarchical delegations apply), alert recipients in M1-07; kept in `localStorage` `dtp-demo-deleghe`.
- `artifacts/dtp-portal/tests/` — `pnpm --filter @workspace/dtp-portal run test` (demo-auth + contract PDF + offer modifications + renewal + legal representative change + delegates per type (U-02, M1-07) + V-02 path (discount code, simulated access, checks, payment choice) + V-04 service page, V-01 cards and V-02 “Seleziona tutto”).
- `artifacts/dtp-portal/public/mockups/` — original HTML prototype screens (22). `dtp-postel-ext.css` and `dtp-postel-ext.js` style and drive the simulated external Postel systems: V-06 access/registration (account in `sessionStorage` `dtp-demo-account`, never the password) and V-07 payment (records the outcome in the V-02 draft). V-02 is a five-step path (Servizi → Accesso → Dati → Contratto → Pagamento) whose draft (cart, codes, data, step state, request reference; never a password) lives in `sessionStorage` `dtp-demo-v02-bozza`; configuration codes hold only services and quantities, sales discount codes live separately in `localStorage` `dtp-demo-discount-codes`. `design/` holds the graphic reference screens supplied by the analysis session (index in `design/index.html`): not part of the navigation, not to be edited; integrate them into the pages named by the issues.
- `artifacts/dtp-portal/public/mockups/dtp-vetrina.css` + `dtp-vetrina.js` — two-level public header, hero banner, service cards and contact form shared by the public pages V-01 … V-05. Images live in `img/`: `dtp-hero.svg` (banner), `dtp-accesso.svg` (login page), `servizi/<id>.svg` (one per service). Graphics and images are designed by the analysis session: do not redraw them.
- `artifacts/dtp-portal/src/index.css` — portal styles.
- `artifacts/api-server/src/routes/health.ts` — `GET /api/healthz`, returns `{"status":"ok"}`.
- `lib/db/` — unused PostgreSQL/Drizzle scaffold; its schema is empty.

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

## Product

The Italian-language portal organizes the imported HTML mockups into storefront, customer, developer and Postel journeys, with search and group filtering. V-01 is the site home page, public, read-only and without cart: header with the offering areas, hero banner with the actions “Acquista” (to V-02) and “Contatta un consulente” (to V-05). Service cards are essential: image, short description and a “starting from” price (price of the minimum quantity, with that quantity); every service card opens the V-04 service page (`?servizio=<id>`: presentation with price and actions, features and purchase steps, offer and prices, videos, FAQ, documentation and related services; an unknown id shows “Servizio non trovato”), whose “Acquista” opens V-02 with that service already in the cart at the minimum quantity, required services added with the usual message. The public pages V-01 … V-05 share the two-level public header. V-05 is the public contact request with formal checks and a confirmation; nothing is sent or saved. The offer is composable: there are no predefined bundles (Base, Medium, Pro, Enterprise) and no top-ups; the customer picks services and quantities, the price is computed as variable component, activation fee and a monthly fee charged per tenant (not per service), and any later change is an upgrade or offer modification. Base, Medium, Pro and Integrator are only customer groupings Postel will use later, not bundles; the offer is sold by workflow and today's catalogue services are examples. A company may own several tenants (distinct technical-commercial configurations); the first tenant is enabled after the first invoice is paid. V-02 follows this order: service configuration and cart (a “Seleziona tutto” command brings every service at least to its minimum quantity, leaving higher quantities unchanged; required services are added automatically with an explanatory message; “Genera codice di configurazione”, a field to re-enter an existing configuration code and a field for the sales discount code); access or registration with the credentials of Postel's access system (external and simulated, no SPID or CIE), with the data carried into the form; company and legal representative data with formal checks on input and tax code / VAT number checks, including their match, before the contract is generated; contract with only the configured services, signed with the legal representative's digital signature outside the page and uploaded as an attachment (PDF or P7M), with an explicit declaration that the signer is the legal representative; automatic signature and company-registry checks (for those not in the company register, tax code / VAT number match); a summary with the first invoice and the choice between “Paga ora” (Postel's payment system, external and simulated) and “Paga dopo” (IBAN and payment reference for a bank transfer); a first email with the outcome and the first invoice; a second email confirming payment, attaching the contract and announcing the customer area activation (tenant and account access only after payment); then first access. Without payment within 60 days (example value) the request lapses. The contract term runs from activation. Postel countersigns nothing (first contract, offer modifications, renewals): checks are automatic and need no sales action; O2-07 shows origin, state and verification outcome, and only the legal representative change keeps a sales approval. Only the legal representative can conclude the first purchase. Offer modifications started by the administrative delegate need the legal representative's approval (kept as evidence), then the delegate signs and the modification becomes active after automatic signature verification; the change of the administrative billing contact is reserved to the legal representative; delegations are hierarchical (the legal representative appoints and edits the powers of every delegate, the administrative delegate only of the operational and technical delegates, the operational delegate only of the technical delegate; replacement and revocation stay with the legal representative); renewal is never tacit and is manual, with expiry reminders; after expiry without renewal data are kept for 90 days (example value); no automatic debit: invoices are paid with “Paga ora” or by bank transfer, and approving an invoice is a non-blocking acknowledgement; overdue invoices get reminders at 7, 15 and 30 days (sales and management control are informed) and the tenant is suspended at 45 days until payment (example values); the legal representative change runs through the public V-03 page, reachable from V-01 and from the invitation that the legal representative or the administrative delegate sends from U-02; the previous account is revoked only after digital-signature and company-registry checks and the sales approval in O2-07. Customer screens include contract management, assistance and notifications; the developer portal includes sandbox/production previews. Access is a demo login at `/accesso` with seven fixed pairs (LR/LR1, DA/DA1, DO/DO1, DT/DT1, C/C1, O/O1, CDG/CDG1), each landing on its role's area (LR: H, also on first login; DA/DO: H; DT: D0; C: O1; O: O3; CDG: O4); V-01 … V-05 stay public; the sales role (C/C1) can open V-02 in assisted mode from O2-09 “Configurazione assistita”, apply a discount on the overall price within a system-checked threshold (`SOGLIA_SCONTO = [DA DEFINIRE]`, demo value 10%) and generate a configuration code carrying only services and quantities (no company or legal representative data) plus a separate discount code that the legal representative enters in the purchase; sales stops at the configuration step and cannot enter data, upload the signed contract or submit the request, which remain with the legal representative; the discount lapses if the legal representative changes the configuration and comes back by re-entering the code; the Workspace hub is at `/workspace` behind the demo session. The linked screens are prototypes, not authenticated live business workflows; displayed customer, billing, and operational information is sample content. Payments, signatures, tickets, notifications and credentials are demonstrations, not live integrations.

## User preferences

The user wants all 20 pages styled after their Poste Italiane reference screenshots: yellow headers and accents, Poste blue, light backgrounds and readable typography, while retaining the Postel identity and all existing workflows.

No first setup: on first login, after activation, the Rappresentante Legale goes straight to the customer homepage H. The legal representative, a single person, always holds every delegation (administrative, operational and technical) and can open the areas of every other customer role, developer portal included. Delegates are appointed only from U, following the hierarchical delegations, possibly more than one per delegation type. Thresholds are changed only in M1-07.

## Gotchas

- HTML filenames under `public/mockups/` must retain their canonical names without the upload timestamp: the screens link to each other using these names.
- Each supplied dashboard includes its own template runtime. Preserve it when updating from source HTML, and re-apply the demo-login wiring afterwards (head links, `DTPAuth.enter(meta)` in `DC.mount`, session bar instead of persona buttons). The persona is no longer a preview control: `props.persona` comes from the demo session role.
- Demo login is NOT security: credentials live in clear text in `public/mockups/dtp-auth.js` and every check runs in the browser. Never describe it as authentication; never store passwords (only the role goes to `sessionStorage` `dtp-demo-role`). "Ripristina dati demo" also removes the obsolete `localStorage` key `dtp-demo-lr-setup` left by older versions.
- `dtp-auth.js` is the single source of truth for accounts, per-page roles (`PAGES`), destinations and guards. It is loaded by the 20 HTML pages, by the React app (classic script in `index.html`, typed in `src/lib/demo-auth.ts`) and by the node tests. `PAGES` must mirror each page's `DC.mount` persona options — `tests/demo-auth.test.mjs` fails if they drift.
- Guards never switch role: a role that cannot open a page is redirected to its own home (anonymous → login with `?next=`). Postel roles cannot open the customer portal; O5 has no link into M1.
- D0 is open to `tec` and `lr`: the customer-portal menu shows the developer portal link to both.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
