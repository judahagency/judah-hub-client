# @judahagency/hub-client

The one shared client that Judah Digital Agency sites use to talk to the **Judah Hub** API:
leads, site settings, blog posts, Google Tag Manager / GA4 tags, phone numbers in E.164 and the
Cloudflare Turnstile captcha. Before this package each site had its own copy of this code.

## Install

Sites install a tagged version straight from GitHub. `dist/` is committed, so there is no build step
and it works the same with npm and bun.

```sh
npm install github:judahagency/judah-hub-client#v1.1.0
# or
bun add github:judahagency/judah-hub-client#v1.1.0
```

To upgrade a site, change the tag in its `package.json` and reinstall. Each site upgrades on its own.

## Use

```ts
// src/lib/hub.ts
import { createHubClient } from "@judahagency/hub-client";

export const hub = createHubClient({
  siteKey: import.meta.env.VITE_HUB_SITE_KEY ?? "<public site key>",
  url: import.meta.env.VITE_HUB_API_URL, // optional, defaults to the production Hub
});
```

```tsx
import { HubError, leadErrorMessage, toE164 } from "@judahagency/hub-client";
import { Turnstile } from "@judahagency/hub-client/react";

const phone = toE164(form.phone, form.phoneCountry); // null when invalid
try {
  await hub.submitLead({ form: "contact", firstName, lastName, email, phone, language: lang, turnstileToken });
} catch (err) {
  toast.error(leadErrorMessage(err, lang)); // bilingual message for the visitor
}

<Turnstile siteKey={settings.turnstile_site_key} lang={lang} onToken={setToken} key={sendCount} />
```

Tags, once in the layout (works with any router):

```tsx
import { HubTags } from "@judahagency/hub-client/react";

const { pathname, search } = useLocation();
<HubTags settings={settings} lang={lang} route={pathname + search} />
// lang can also be a function, read when each page view is sent: lang={() => document.documentElement.lang}
```

Site chat, once in the layout (shows only when the Hub's chatbot module is on for the site):

```tsx
import { HubChat } from "@judahagency/hub-client/react";

<HubChat client={hub} lang={lang} colors={{ accent: "#facc15", onAccent: "#111827" }} />
// A page that already has client.getSite(lang) can pass it: site={site}
```

It brings its own styles (no Tailwind needed) and a WhatsApp button inside the panel, so a site that shows the chat
should hide its own floating WhatsApp button: `if (useHubChatOn(hub, lang)) return null;` (same request as HubChat).
Colors can use the site's CSS variables, e.g. `accent: "hsl(var(--primary))"`. `mobileOffset` lifts the button above a
sticky mobile bar.

### What is in it

| Export | What it does |
| --- | --- |
| `createHubClient({ siteKey, url?, timeoutMs? })` | `submitLead`, `getSite(lang?)`, `getSettings()`, `getPosts(lang?)`, `getPost(slug, lang?)`, `getItem(module, slug, lang?)` |
| `HubError` | Thrown on any failure. `code` is the Hub's error (`invalid_phone`, `missing_name`, `invalid_captcha`, `too_many_requests`...) or `network` / `timeout` / `http_<status>` |
| `leadErrorMessage(err, lang)`, `knownLeadError(err, lang)` | A short ES/EN message for the visitor (the second returns null for unknown errors, so a form can keep its own text) |
| `toE164`, `PHONE_COUNTRIES` | Phone numbers for GoHighLevel and WhatsApp (US and Colombia, names in ES/EN) |
| `pickTag`, `loadTag`, `track`, `trackPageView`, `contactClickEvent` | GTM / GA4 loading and events |
| `client.sendChat`, `client.getChat`, `chatVisitorToken`, `chatErrorMessage`, `telLink`, `whatsappLink` | Site chat (Hub chatbot module) |
| `hubText`, `translationSlugs` | Bilingual Hub texts and post slugs per language |
| `react`: `Turnstile`, `HubTags`, `useHubTags`, `useLeadContact`, `HubChat`, `useHubChatOn` | React pieces (React is an optional peer dependency). `useLeadContact(lang, turnstileSiteKey)` holds a contact form's name / email / phone / captcha state and checks |

Ads: the client keeps the ad in the landing address (Google click id, or a paid `utm_medium`) for 30 days in localStorage and sends it
with every lead and chat, so the Hub can say what each campaign brought. Create the client when the page loads, before any navigation.

`submitLead` retries once on a dropped connection (never after a timeout, when the Hub may already have
the lead) and sends a `generate_lead` event with only the form, service and language, never the
visitor's details.

## Develop

```sh
npm ci
npm run lint && npm run typecheck && npm test
npm run build   # commit dist/ together with src/ (CI checks they match)
```

## Release

1. Update `version` in `package.json` and `CHANGELOG.md`, run `npm run build`, merge to `main`.
2. Tag that commit `vX.Y.Z` and push the tag.
3. Bump the tag in each site, one pull request per site.

Semver: a change that needs edits in the sites is a major version.
