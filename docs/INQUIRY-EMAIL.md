# Inquiry email

The Events Worker sends its own inquiry notifications. It checks the request origin, fields and its own rate limit, verifies the Turnstile token (hostname must be the request's host, action `events_inquiry`), then posts to the Google Apps Script relay in the atlas repository (`v2/integrations/google-apps-script/Code.gs`), which emails the fixed Workspace recipient with the visitor as Reply-To. Publishing a change here is enough to change the email; no other site has to be published.

Until December 2026 Events forwarded the form to the Science Worker (`ymg-science-website`), so email changes also needed a manual Science publish. That handoff is gone.

## Production secrets

Set on the `ymg-events-website` Worker by the owner; never committed, never in this repository's files or chat:

| Secret | Where the value comes from |
| --- | --- |
| `TURNSTILE_SITE_KEY` | Cloudflare dashboard → Turnstile → the widget covering `ymgconsultingservices.com` (public value) |
| `TURNSTILE_SECRET_KEY` | Same widget → secret key |
| `GOOGLE_RELAY_URL` | Apps Script → Deploy → Manage deployments → the web app URL ending in `/exec` |
| `GOOGLE_RELAY_SECRET` | Apps Script → Project settings → Script properties → `RELAY_SECRET` |

Science uses the same relay and widget; sharing them is fine, since each site only needs the values, not the other site.

## The email

Subject: `New Live Events inquiry · <inquiry type> — <sender name> (<business>)`, at most 160 characters (the business is dropped first). The body is a structured layout (heading, key facts for date/guests/budget/format, sender, quoted message, reply hint) that the relay renders as HTML, plus a matching plain-text version. A body the relay would refuse as too large is sent as plain text alone.

## Failures

If intake is not configured or fails, `/api/events/health` reports the `intake` category and the alerts in [analytics operations](ANALYTICS-OPERATIONS.md#health-endpoint) fire. The form then shows the email address instead.

A relay acceptance is not mailbox delivery. A real submission and inbox receipt remain the final check; invalid-token checks must reject without sending mail. Do not bypass Turnstile or publish relay credentials.
