# Answers for the store forms

Prepared from what the app actually does (see `/privacy-policy/` and `docs/security-policy.md`). Read them before submitting: you are the one declaring them, and a wrong answer can get the app removed. If the app changes, these change too.

## Google Play: Data safety

**Does your app collect or share any of the required user data types?** **No**, as long as the story writer is switched off on the live site (it is, unless you deploy `product/server` with an Anthropic key).

Why that's accurate:
- Names, progress and recordings stay on the phone. Nothing is uploaded.
- Private listening turns speech into words on the phone.
- Feedback, check-ins, voice messages, backups and sound files are only ever sent by the parent, through their own email or messaging app (Android's share sheet). The app itself transmits nothing. Google treats data that the user shares through another app as not collected by your app.
- The speech pack download sends no user data.

If you switch the story writer on, change the answer to **Yes** and declare:
- **App activity → Other actions** (the reading step and the topics the child likes, sent when the parent asks for a new story).
- Collected: yes. Shared: no. **Processed ephemerally: yes.** Optional: yes. Purpose: **App functionality**.

**Security practices:**
- Data encrypted in transit: **Yes** (HTTPS only).
- You can request that data be deleted: **Yes**. "Start over" in Settings deletes everything; email for anything sent to you.
- Independent security review: No.

**Account creation:** none. No account deletion URL is needed.

## Google Play: App content

- **Privacy policy:** `<siteUrl>/privacy-policy/`
- **Ads:** No, the app doesn't contain ads.
- **App access:** All functionality is available without special access. There's no login. The microphone is optional: tap mode works without it.
- **Content rating** (IARC questionnaire, category *Reference, news or educational*): no violence, fear, sexuality, bad language, drugs, gambling or crude humour. No user-to-user communication or content sharing between users, no location sharing, no digital purchases. Expected rating: **Everyone / PEGI 3 / USK 0**.
- **Target audience:** **18 and over**. Hearth is used by parents; children listen while the parent reads.
  - If Play asks whether the listing could unintentionally appeal to children, it shows picture-book art, so answer honestly.
  - Hearth already meets the Families policy requirements: no ads, no ad or analytics SDKs, no data collection, and a privacy policy.
- **News app:** No. **Government app:** No. **Financial features:** None. **Health:** No.
- **Data safety:** see above.

## Google Play: testing before production

**Personal developer accounts** made after November 2023 must first run a **closed test with at least 12 testers for 14 days in a row** before they can apply for production. The first round with parents (see `docs/testing/`) plus a few friends and partner staff can be that test.

**Organization accounts** (needs a D-U-N-S number) skip this rule.

## App Store Connect: App Privacy

**Data Not Collected.**
- The iPhone app transmits nothing on its own.
- It never uses an online speech service, and never calls the story writer.
- Anything the parent sends (feedback, a sound file, a backup) goes through iOS's share sheet, by their choice, to whoever they choose.

This matches the privacy manifest built into the app (`PrivacyInfo.xcprivacy`: no tracking, no data collected).

## App Store Connect: other answers

- **Age rating:** 4+. Answer "None" to every content question.
  - **Unrestricted web access:** No. Links to the website open in Safari.
  - **Made for Kids:** No. Hearth is for parents; children don't use it on their own.
- **Category:** Education (primary). Books (secondary, optional).
- **Encryption:** the app uses only standard HTTPS. This is already declared in the app (`ITSAppUsesNonExemptEncryption = NO`), so no export documents are needed.
- **Sign-in required:** No.
- **Content rights:** all stories and art are Hearth's own. The speech recogniser and model are Apache-2.0 open source, with licences inside the app.

## Notes for Apple's reviewers (paste into "App Review Information → Notes")

> Hearth is a reading coach for adults (parents and caregivers) who find reading hard. There is no account or login.
>
> Quickest way to see everything: on the first screen, tap "Showing Hearth to someone? Use a demo family". Then:
> - **Practise first:** read out loud, or tap any word for help.
> - **Read it with Mateo:** story time.
> - **Tell it from the pictures:** Picture night.
>
> To try setup instead: at the microphone step, choose "Just show me how it works". A demo reader then reads by itself, so you don't need to speak.
>
> **Microphone:** used only while the parent reads aloud, to follow along and help with hard words. Speech is recognised on the device by a bundled open-source recogniser (Vosk). Audio is never sent anywhere or stored, except recordings the parent chooses to make for their child, which stay on the device.
>
> **Notifications:** optional, a daily bedtime reminder scheduled on the device (Settings → Bedtime reminder).
>
> **Native features:** on-device speech recognition, recording, the share sheet for sound files and certificates, local notifications, and full offline use.
>
> Contact: `<contact email>`

## Screenshots and artwork

| Store | What | File |
|---|---|---|
| Google Play | App icon 512 × 512 | `store/icon-512.png` |
| Google Play | Feature graphic 1024 × 500 | `store/feature-graphic.png` |
| Google Play | Phone screenshots 1080 × 2160 | `store/screenshots/android/en/`, `…/es/` |
| App Store | iPhone 6.9" screenshots 1320 × 2868 | `store/screenshots/ios/en/`, `…/es/` |
| App Store | App icon | built into the app (`ios/resources/AppIcon-1024.png`) |

The app is iPhone-only, so no iPad screenshots are needed.

To regenerate:
- screenshots: `node store-shots.mjs`, with the dev server running;
- artwork: `node render-art.mjs`.
