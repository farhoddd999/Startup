# Privacy, safety and trust

Hearth's users are adults who have often hidden their reading difficulty for years, and their young children. A single privacy failure would end the trust Hearth depends on. These are commitments, not settings.

## Commitments

1. **Private by default.** Practice happens on the phone. No one, including program staff and Hearth employees, sees which words a parent struggled with.
2. **Voice stays on the phone** in the production app. Speech recognition runs on the device. Recordings of the parent reading are stored only on the phone, are never uploaded, and are deleted with one tap.
3. **No ads, no data sales, no tracking pixels.** Ever. Written into our terms and into our public benefit corporation charter.
4. **Programs see a summary, with consent.** Nights read, practice minutes, sounds learned (step), words-you-can-read count. Never recordings, mistakes, hints or story text. Families can stop sharing at any time; the app keeps working.
5. **Children are not users.** Hearth does not collect information from children. The child's name and look are entered by the parent, stay on the device, and are used only to personalise stories.
6. **No reading required to understand privacy.** The privacy promise is spoken, short, and shown before any question is asked.

## Data inventory

| Data | Where it lives | Who can see it | Retention |
|---|---|---|---|
| Child's first name, age band, look; what child calls parent; interests | Phone | Parent | Until reset |
| Learner model (per-pattern estimates), reading history | Phone | Parent | Until reset |
| Voice during practice | Processed on device (production); not stored | Nobody | Not retained |
| Parent's recordings for playback (may include the child's voice) | Phone (IndexedDB); never uploaded | Parent | Until deleted: per story, all at once in Settings, or reset |
| Sound file made from a recording ("Send your voice") | Made on the phone; leaves only when the parent sends it; no names in the file | Whoever the parent sends it to | Outside our control once sent; the app says so before sending |
| Generated stories | Phone; story cache on server keyed by step and interests, **without names** (placeholders) | Parent | Cache: reusable content only |
| Program summary (if consented) | Hearth server | Program staff for that program | Duration of contract + 1 year, then deleted |
| Program code | Phone, server | Program | Contract |

**Listening in the prototype:** Hearth uses **private listening** wherever the browser can do it: the Web Speech API's on-device mode (`processLocally`), where the browser downloads a speech pack once and audio never leaves the phone. Today only Google Chrome on computers supports it; Chrome on Android and Safari on iPhone don't (as of November 2026). Hearth asks the browser at start-up (`SpeechRecognition.available`), offers the one-time download (`SpeechRecognition.install`), and passes the story's words as phrases to listen for. Rules:

- With private listening ready, Hearth only listens on the device. If the pack goes missing, it switches to tapping and says so; it never moves to an online service by itself.
- Where private listening isn't possible (Safari on iPhone, Firefox, other Chromium builds), the browser's online speech service is used **only after the parent says yes** on the microphone screen, with the notice above the button (spoken and on screen). The choice can be changed in Settings. Families who chose voice before this existed, under the earlier notice, keep their choice.
- The child's name can only be said aloud during setup with private listening; otherwise it's typed.
- Hearth asks the availability question only in Google Chrome: in other builds of the same engine, the question exists without the service, and asking can crash the page. A crash guard stops it asking again on the same browser version.

**Private listening on phones (speech pack):** where the browser has no on-device recogniser of its own (Chrome on Android, Safari on iPhone, Firefox), Hearth offers its own: Vosk (Apache-2.0) compiled to WebAssembly, running in a dedicated worker, with the small US English model (Apache-2.0, Alpha Cephei). Rules:

- One-time download of 28.4 MB from our own site, offered with its size and "best on Wi-Fi" before anything downloads; never automatic. The engine's files are kept in their own cache; the unpacked model lives in the phone's IndexedDB and works offline.
- The model is split into parts of at most 20 MiB, listed in a manifest with each part's SHA-256; the worker refuses any part that doesn't match, and only fetches parts from our own origin.
- It listens only for the page's words plus `[unk]` (a grammar), so the general language model isn't shipped (it doesn't change accuracy in grammar mode; tested).
- If the browser clears the pack, Hearth notices before starting the engine and offers the download again instead of letting the engine re-download it silently.
- The pack contains no personal information. "Remove the speech pack" in Settings deletes it.
- The worker runs under its own Content-Security-Policy (`script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self'; default-src 'none'`); the app's own policy is unchanged and still forbids eval.

Tested in Chromium end to end, with a natural-voice recording as the microphone: download and checks, following a page of a story, a tampered part refused, a cleared pack not re-downloaded, and listening with no internet. Still to confirm on real Android phones and iPhones (speed on older phones, and Safari's handling of the worker's own policy).

**Tester feedback:** the prototype has no server and no analytics. Feedback is composed on the phone and shown in full before the tester shares it through their own share sheet, email or copy/paste. It contains what the tester chose (a face, quick notes, free text, an optional voice message), the build number, the browser and platform, how Hearth was listening (private, browser service, or tap), the tester code if one was given (a label like P03, never a name), and, only if switched on, a practice summary of counts (sessions, words read, hints, current step). It never includes the child's name or the parent's story recordings.

**Tester check-in:** after 3 and about 10 nights, the app offers five tap-to-answer questions (ease of use, confidence reading aloud after practising, the child's enjoyment, whether they'll keep using it, one thing to change). It's sent the same way as feedback, only when the tester chooses, and the app adds no names. The questions and the plan for the first round are in [`testing/`](testing/).

## Regulatory map (to confirm with counsel)

- **COPPA:** the child is not a user and provides no information; the parent is the user. We will still follow COPPA-style practices for anything that references a child (minimisation, parental control, no third-party sharing).
- **FERPA:** Head Start programs and schools may treat shared summaries as education records. Partner agreements will include FERPA-compliant terms (school official exception, purpose limitation, deletion).
- **State student privacy laws** (e.g., SOPIPA-style laws): applies to school-adjacent deployments; no targeted advertising, no profiling, no sale.
- **Health plans:** if a Medicaid plan funds Hearth, only aggregate, de-identified outcome data is shared unless the member explicitly consents. No protected health information is needed.
- **Recordings:** never leave the device, which avoids biometric and voice-data obligations; to be reviewed per state (e.g., Illinois BIPA does not apply to data we never collect, but counsel should confirm).

## AI and content safety

- The story writer can only use: the parent's safe vocabulary, taught heart words, and placeholders for names. A blocklist removes profanity and violent or adult words from the vocabulary it is given, and any story containing a blocked word is rejected.
- The writer's instructions require calm, warm, bedtime-appropriate stories with no scary or sad endings.
- Scenes can only use a fixed set of friendly illustration elements; the model cannot generate images.
- Generated stories carry a "written for you" tag. In pilots, every generated story is reviewed by a person before release; later, a sample is reviewed weekly.
- Requests to the model contain no names: the child and parent appear only as the placeholders `{child}` and `{grownup}`, filled in on the phone. Only interests and the reading step are sent.
- Refusals are handled: the engine falls back server-side, and if no story is produced, the app uses the library.

## Security basics (pre-pilot checklist)

- [x] On-device speech recognition where the browser supports it (private listening), with the browser's online service only after a clear yes
- [x] Private listening on phones without a built-in on-device recogniser (Hearth's speech pack)
- [ ] Confirm the speech pack on real Android phones and iPhones
- [ ] Once the speech pack is confirmed on real phones, remove the online recogniser from production builds
- [ ] Encrypted local storage for the learner model and recordings
- [ ] Partner dashboard behind SSO / magic links; role-based access per program
- [ ] Program summaries encrypted at rest; data processing agreement with every partner
- [ ] Data deletion on request within 30 days; self-serve reset on the phone
- [ ] Third-party privacy review before the first pilot; annual thereafter
- [ ] Incident response plan and notification process

## Recordings and children's voices

Story-time recordings can capture the child's voice. Under the amended COPPA rule (in full effect from 22 April 2026), audio recordings count as personal information. Hearth stays clear of collecting them: recordings never leave the phone unless the parent sends them, to someone they choose. The app says this when recording is first turned on, in the recording sheet before the Send button, and in Settings, where all recordings can be deleted. Feedback voice messages carry a "listen first" note; the team transcribes and then deletes any voice message it receives. Full details are in the [security policy](security-policy.md).

