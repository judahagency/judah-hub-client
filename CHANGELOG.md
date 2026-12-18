# Changelog

## 1.1.0

- Site chat (Hub chatbot module): `client.sendChat` / `client.getChat`, browser helpers (`chatVisitorToken`,
  `savedChatConversation`, `saveChatConversation`, `chatErrorMessage`, `telLink`, `whatsappLink`) and the React
  `<HubChat>` widget: a self-styled floating button and chat panel (ES/EN, call and WhatsApp buttons, colors per site)
  that shows only when the chatbot module is on.

## 1.0.0

First version, unifying the Hub client code copied in the agency site, Timothy Plumbing, Corita Insurance,
Michi Painting and Beauty & Green Garden.

- `createHubClient`: leads (one retry on network errors, `HubError` codes, `generate_lead` event), site settings,
  modules, module items and blog posts, with a 15 s timeout.
- `leadErrorMessage` / `knownLeadError` in Spanish and English.
- Tags: Google Tag Manager or GA4 from the Hub settings, page views and contact-click events.
- Phone: `toE164` and `PHONE_COUNTRIES` (US, Colombia).
- React: `Turnstile` (with `size` and `onError`), `HubTags` / `useHubTags` (router-agnostic), `useLeadContact` (contact form state and checks).
