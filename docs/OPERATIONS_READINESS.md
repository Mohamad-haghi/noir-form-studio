# Operations Readiness — Open Controls and Acceptance Gates

Last reviewed: 2026-12-20

This document records repository-level findings that must be resolved or explicitly accepted before a real production launch. It is not a privacy policy, a backup-provider statement, or authorization to deploy. Findings describe the current repository implementation only; they do not prove what an external hosting or database provider may offer.

## Current verified safeguards

- The supported application runtime is the standalone Node.js / Nitro `node_server` output.
- PostgreSQL access is server-side through `DATABASE_URL`; the connection pool is bounded.
- Public booking creation and customer cancellation are server-gated and remain disabled unless `PUBLIC_BOOKING_ENABLED` is exactly `true`.
- Booking creation uses an HMAC of the normalized phone number for a per-phone rate limit, and admin login uses an HMAC of the normalized username for a per-username rate limit.
- Admin sessions have a 30-minute idle timeout and an 8-hour absolute timeout. Session and CSRF tokens are stored as hashes.
- Successful admin logins and recovery-code logins, and selected administrative mutations, create audit events.
- CI runs migrations and seeds against an ephemeral PostgreSQL service and exercises booking, authentication, and database constraints.

## Open operational controls

### 1. Data retention and deletion

Repository review found no documented retention schedule, customer-data purge job, or supported deletion workflow for booking records. Booking rows contain customer names, phone numbers, and optional notes. Admin audit events and expired session rows also have no scheduled retention cleanup in the application.

The current lazy cleanup of booking and admin login rate-limit rows is request-driven; it is not a scheduled maintenance process. It does not constitute a customer-data retention policy.

Before launch, the owner must approve:
- Retention periods for completed, cancelled, and abandoned booking/customer records.
- Whether customer notes should be retained at all, and for how long.
- Retention periods for admin audit events, expired/revoked sessions, and rate-limit records.
- A deletion/export request process and the roles authorized to perform it.
- Whether legal/accounting obligations require specific records to be retained.

Do not invent retention durations or automatically delete customer records until those decisions are approved. Then implement the approved policy with tested, auditable maintenance operations.

### 2. Backups and restore

The repository currently provides migration and seed scripts, but no repository-owned backup/restore command or documented restore acceptance procedure was found. CI database tests use a temporary PostgreSQL instance; they are not backups and do not demonstrate recoverability.

This finding does not establish whether an eventual hosting or database provider offers managed backups.

Before launch:
- Select the database provider only after the owner approves the hosting/database plan.
- Verify provider backup capability, retention, encryption, access controls, and recovery-point/recovery-time guarantees from provider documentation and account settings.
- Define who can initiate and restore backups.
- Create a documented, encrypted backup/export procedure appropriate to the selected provider.
- Perform a restore into an isolated non-production database and verify schema, booking integrity, admin access recovery, and application health.
- Record the restore result and repeat it on an owner-approved schedule.

No provider, paid plan, production database, or backup service is selected or activated by this document.

### 3. Automated abuse controls and trusted proxy

The current booking write limit is keyed by HMAC of the normalized customer phone number; admin login throttling is keyed by HMAC of the normalized username. Neither is an IP-based limit. The public availability GET endpoint also has no application-level request throttle in the reviewed route.

Do not trust `X-Forwarded-For` or similar client-supplied headers as an IP identity. Before implementing IP-based limits, identify the actual hosting/proxy topology and configure an explicit trusted-proxy boundary. Then add limits at the edge and/or application layer with tests for spoofed forwarding headers, IPv4/IPv6 normalization, shared networks, and legitimate customer traffic. Add bounded query/response behavior and abuse monitoring for availability requests.

### 4. Authentication audit completeness

Successful logins and selected privileged actions are audited, but failed login attempts are not written to `admin_audit_events`. The login throttle table stores a keyed username hash and attempt-window metadata, but it is operational throttling state rather than a complete security audit trail.

Before launch, decide whether failed attempts should be recorded as aggregated events or individual events, define retention and access restrictions, and ensure logs never contain passwords, TOTP values, recovery codes, session tokens, raw IP addresses, or raw usernames. Any implementation must preserve generic authentication responses and avoid creating an unbounded audit-write path.

### 5. Barber-operator authorization scope

The current `admin_users` schema stores the `owner_admin` / `barber_operator` role but has no foreign-key association between a barber-operator account and a specific barber. `requireOperationalAdmin` accepts either role without applying a barber scope. In the reviewed booking, calendar, schedule, and service APIs, this means a barber-operator session can read the shared booking and schedule datasets; booking mutations are not constrained to one barber; schedule mutations accept any active barber ID (and global exceptions); and service mutations can change the shared catalog. Booking responses include customer contact details and optional notes.

This is a material least-privilege gap, not merely a UI navigation issue. No barber-operator accounts have been provisioned, and none should be created until server-side scoping is implemented and tested.

Before enabling barber-operator accounts:
- Add a mandatory barber association for the `barber_operator` role and include it in the authenticated server-side identity.
- Scope booking list, calendar, and booking mutations to that linked barber; do not rely on client-supplied barber IDs.
- Scope working-hours and barber-specific schedule exceptions to the linked barber. Only owner admins may create or modify global exceptions.
- Restrict shared service-catalog changes to owner admins, or explicitly design and test a narrower per-barber service workflow.
- Add negative authorization tests proving one barber operator cannot read another barber's customer data, change another barber's bookings or schedule, or alter global settings.
- Preserve owner-admin access to the complete business operation and audit every privileged change.

Do not treat hiding controls in the dashboard as authorization. Every scope restriction must be enforced by server-side queries and mutation checks.

### 6. Error reporting and log data minimization

The current browser error reporter calls optional `window.__lovableEvents` and `window.__lovableReportRuntimeError` hooks. Repository code documents the latter as editor-preview-only; the presence and operation of either hook in the eventual production runtime have not been verified. Do not treat these optional hooks as production monitoring or alerting.

The server-side error capture wrapper replaces `console.error` and expands Error objects into messages, stacks, and cause chains (up to five levels and 8,000 characters). The Node server also consumes a recently captured error when normalizing a framework-generated generic 500 response. This preserves diagnostic detail, but error messages, stack frames, and nested causes can contain request-derived or other sensitive values depending on the failure source. No source-aware redaction or structured logging policy has been verified. The wrapper's five-second in-memory capture window is diagnostic correlation, not durable monitoring.

Before launch:
- Identify the actual production log destination, access controls, retention, and any third-party processing.
- Review error sources and establish a structured, redacted logging policy that excludes credentials, tokens, customer contact details, and request bodies.
- Preserve a useful correlation identifier and safe error category while avoiding raw usernames, raw IP addresses, and customer data.
- Verify production error capture and alert delivery with a controlled non-sensitive test event.
- Do not claim monitoring coverage until the complete path from application error to an owned alert has been demonstrated.

Do not remove stack/cause diagnostics indiscriminately; implement and test source-aware redaction after the log destination and policy are known.

### 7. Content Security Policy (CSP)

A nonce-based `Content-Security-Policy-Report-Only` response policy is now implemented for HTML requests in the supported Node.js application. Each HTML response receives a fresh 128-bit random nonce, passed into TanStack Start SSR; the policy includes the nonce in `script-src` and `style-src`, permits the observed Google Fonts origins, and sets `Cache-Control: private, no-store` to prevent shared caching of nonce-bearing HTML. The current policy also defines `default-src`, `font-src`, `img-src`, `connect-src`, `base-uri`, `form-action`, `frame-ancestors`, and `object-src`.

CI verifies the homepage report-only header, required directives/origins, nonce presence on SSR script/style tags, matching nonce metadata, no-store caching, and distinct nonces across successive responses. This is automated verification of the tested homepage response; it is not evidence that every route, browser integration, or external runtime dependency has been reviewed.

The policy is report-only: it does not block resources. No CSP violation reporting endpoint or production violation-collection pipeline has been configured, so do not claim that violations are centrally collected or monitored. The report-only header is part of the application source/Node build; it is not active on the currently observed public Cloudflare Worker deployment.

Before enforcing CSP:
- Inspect report-only behavior on representative public, admin, error, and future booking routes in the actual supported Node.js staging runtime.
- Collect and review violations through an owner-approved, privacy-reviewed reporting mechanism or controlled browser testing; avoid sending customer data to an unapproved third party.
- Confirm all script, style, image, font, and connection origins from observed behavior, then narrow the policy to the minimum required set.
- Add route-level and browser-level regression coverage for SSR, hydration, admin login, and booking-disabled behavior.
- Enforce only after violations are understood and staging acceptance is complete.

Do not add `unsafe-inline` or broad wildcards merely to silence violations, and do not enforce an untested restrictive policy that could break the application.

### 8. Maintenance and monitoring

There is no scheduled maintenance runner configured in the repository. The following operational tasks therefore remain to be designed after the hosting topology is approved:
- Cleanup of expired sessions and rate-limit state.
- Monitoring of database availability, application errors, failed authentication spikes, and booking API abuse.
- Alert ownership and incident response steps.
- Migration execution, rollback/recovery strategy, and post-migration verification.
- Secret rotation and owner-account recovery procedure.

The existing `GET /api/health` endpoint checks database connectivity. It is a health probe, not a monitoring, alerting, backup, or restore system.

## Launch blockers / explicit acceptance gates

Do not enable public booking or declare the site production-ready until:
1. The actual application database and hosting target are identified and owner-approved.
2. A written retention/deletion policy is approved and implemented.
3. Backup and restore have been demonstrated in an isolated environment.
4. The trusted-proxy and abuse-control model is defined and tested.
5. Failed-login audit handling and audit retention are resolved.
6. Production logging, error capture, alert ownership, and incident procedures are verified and documented.
7. CSP has been safely evaluated and tested, or its temporary deferral is explicitly accepted with compensating controls.
8. Scheduled maintenance, monitoring, and incident procedures are documented.
9. Staging acceptance is completed and the owner explicitly approves launch.

## Scope and non-actions

This review and document change no infrastructure. No database was created or modified, no user accounts or secrets were provisioned, no external service was activated, no Cloudflare Worker was changed, no deployment occurred, and public booking remains disabled. Visual review remains deferred until technical completion.
