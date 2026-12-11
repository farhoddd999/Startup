# Hearth information security policy

Version 1, November 2026. Owner: the Hearth founder (contact address on the website). Review: every six months, and whenever we change what information we handle or how. Next review due: **May 2027**.

This is our written information security programme. It's short on purpose: Hearth is designed to hold as little as possible, so most of our security comes from not having the data at all.

## 1. What we hold, and where

| Information | Where it lives | Who can reach it | How long |
|---|---|---|---|
| Family details (child's first name and age, what the child calls the parent, picture choices, interests) | The parent's phone only (browser storage for the Hearth app) | The parent | Until "Start over" |
| Reading progress, warm-up words, stickers, settings | The parent's phone only | The parent | Until "Start over" |
| Recordings of the parent reading (may include the child's voice) | The parent's phone only (IndexedDB) | The parent | Until deleted: per story, all at once in Settings, or "Start over" |
| Sound files made from recordings | Made on the phone; leave only when the parent sends them | Whoever the parent sends them to | Outside our control once sent |
| Speech pack (Hearth's on-device speech model) | The parent's phone, if they download it. Same for everyone: no personal information | The parent | Until removed in Settings |
| Speech while practising | Private listening: processed on the device, never sent. Browser speech service (only after the parent says yes): processed by the browser maker | Private: nobody. Service: the browser maker | Hearth keeps nothing |
| Story requests | Our story server, passed to Anthropic's API: reading step and interests only, **never names** | Our server (in memory), Anthropic | Not stored by us; Anthropic per its API terms |
| Feedback and check-ins | Wherever the tester sends them (usually our contact inbox) | The Hearth team | Text: until the testing round's report is written. Voice messages: deleted once transcribed into the tracker |
| Tester tracker | Private spreadsheet | The Hearth team | Codes only (P01…), never names or phone numbers. Deleted 12 months after the round ends |
| Website and app requests | Hosting provider logs (IP address, page, time) | Hosting provider | Provider's standard period |

We do not hold: accounts, passwords, email addresses of families, payment details, location, contacts, photos, analytics or advertising identifiers.

The store apps hold nothing more. The Android app (a Trusted Web Activity) is the website running in Chrome. The iPhone app carries the same files: it never uses an online speech service or the story writer, and its optional bedtime reminder is a notification scheduled on the phone. Its privacy manifest declares no tracking and no data collected.

## 2. Children

Hearth is for adults. Children don't use it on their own and don't have accounts. We don't collect personal information from children. A recording may capture a child's voice; it stays on the parent's phone unless the parent sends it, and the app says so before recording and before sending. Under the amended US children's privacy rule (COPPA, in full effect from 22 April 2026), audio recordings are personal information; we keep it that way by not receiving them. If a family sends one to us as feedback, we transcribe and delete it.

## 3. Controls in place

- **Data minimisation by design:** no server-side store of family data; names never leave the phone (stories come back with placeholders).
- **No third-party code:** the app and website load only our own files. Content Security Policy: scripts only from our own origin, no inline scripts, no eval.
- **Speech engine isolation:** the speech pack's engine (WebAssembly) runs in a dedicated worker served from `/product/vendor/` with its own policy: it may compile WebAssembly and build functions (`'wasm-unsafe-eval' 'unsafe-eval'`), but has `default-src 'none'`, may only fetch from our own origin, and has no access to the page. The app's policy does not allow eval.
- **Speech pack integrity:** built reproducibly from pinned sources (npm package at an exact version with lockfile integrity; model zip checked against a pinned SHA-256). Every part carries a SHA-256 in its manifest, and the worker refuses parts that don't match or that come from another origin.
- **Transport:** HTTPS only (`upgrade-insecure-requests`, and `Strict-Transport-Security` for a year).
- **Isolation:** `X-Frame-Options: SAMEORIGIN`, `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy: same-origin`; microphone allowed only for our own origin; other powerful features switched off by `Permissions-Policy`.
- **Story server:** same-origin check, JSON only, size limits, input allowlists, rate limits (5 per 10 minutes and 60 per hour per address), output validated as decodable and free of markup before it reaches a phone. The API key lives only in the hosting provider's environment variables.
- **Secrets:** never committed. Deploy previews from work branches are switched off.
- **Feedback:** composed on the phone and shown in full before sending; no automatic sending.
- **Local data on the phone:** the family's saved progress and the parent's recordings are encrypted by Hearth (AES-GCM, 256-bit) before they are written. The key is made on the phone, cannot be read out by any script (non-extractable Web Crypto key), and is kept in the browser's IndexedDB apart from the data. Each sealed value is bound to its place, so one recording can't be swapped for another. Data saved before this was added is encrypted the first time the new version opens. Nothing about the family sits on the phone as plain text, and anything that reads only the saved data (a storage dump, a tool that copies one store) gets nothing readable. The browser keeps the key in the same profile, so a full copy of the browser's profile plus expert work could still open it: the main protection remains the phone's own lock and disk encryption, and this is a layer on top. Where Web Crypto or IndexedDB isn't available (some private windows), Hearth keeps data unencrypted, as before. A backup file the parent saves on purpose is not encrypted, and the app says so.

## 4. Access

Only named Hearth team members can reach the contact inbox, the tester tracker, the hosting dashboard and the API key. Two-step sign-in is required on each. Access is removed the day someone leaves the team.

## 5. Vendors

| Vendor | What they handle | Why |
|---|---|---|
| Hosting provider (Cloudflare or Vercel) | Website and app files; request logs | Hosting |
| Anthropic | Story requests (step and interests, no names) | Writing new decodable stories |
| Browser makers | Speech audio, only when the parent turns on the browser's speech service | Speech recognition where private listening isn't possible |
| Google Play and Apple App Store | Distribute the apps; they hold your store accounts, not families' data | Publishing |
| Alpha Cephei (Vosk model and engine, open source) | Nothing: we build the speech pack from their published files and host it ourselves | Private listening on phones |

Before a pilot, each programme partner gets a data processing agreement, and this list is checked again.

## 6. If something goes wrong

1. Contain it: revoke keys, take the affected part offline.
2. Work out what was exposed and whose.
3. Tell affected families and programme partners as soon as we can, in plain words, and within any legal deadline that applies.
4. Fix the cause, write down what happened, and update this policy.

Report a security problem to the contact address on the website. We reply within three working days.

## 7. Before the first pilot

- [x] Private listening on phones (Hearth's speech pack), tested in Chromium
- [ ] Speech pack confirmed on real Android phones and iPhones
- [x] Encryption of local storage, tested in Chromium
- [ ] Encryption confirmed on real Android phones and iPhones (iPhone app included)
- [ ] Data processing agreements with partners
- [ ] Full privacy policy reviewed by counsel
