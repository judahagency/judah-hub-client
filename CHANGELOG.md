# Changelog

## 1.2.0

- Leads and chat messages say which ad brought the visitor. The client reads the landing address when it is created
  (`gclid`, `gbraid`, `wbraid`, or a paid `utm_medium`), keeps the last ad for 30 days in the browser, and sends it as
  `attribution`. Sites only need to update the package and create the client when the page loads, as they already do.

## 1.1.0

- Site chat (Hub chatbot module): `client.sendChat` / `client.getChat`, browser helpers (`chatVisitorToken`,
  `savedChatConversation`, `saveChatConversation`, `chatErrorMessage`, `telLink`, `whatsappLink`) and the React
  `<HubChat>` widget: a self-styled floating button and chat panel (ES/EN, call and WhatsApp buttons, colors per site)
  that shows only when the chatbot module is on. It loads the site itself when not given one; `useHubChatOn` lets a
  site hide its own WhatsApp button while the chat is on. `mobileOffset` for sites with a sticky mobile bar.

## 1.0.0

First version, unifying the Hub client code copied in the agency site, Timothy Plumbing, Corita Insurance,
Michi Painting and Beauty & Green Garden.

- `createHubClient`: leads (one retry on network errors, `HubError` codes, `generate_lead` event), site settings,
  modules, module items and blog posts, with a 15 s timeout.
- `leadErrorMessage` / `knownLeadError` in Spanish and English.
- Tags: Google Tag Manager or GA4 from the Hub settings, page views and contact-click events.
- Phone: `toE164` and `PHONE_COUNTRIES` (US, Colombia).
- React: `Turnstile` (with `size` and `onError`), `HubTags` / `useHubTags` (router-agnostic), `useLeadContact` (contact form state and checks).
