# Asha Saathi

Asha Saathi is a planned voice-first mobile app for ASHA workers. **Starting in Bihar.** This Hindi-first mobile web prototype uses fictional visits and runs in Android Chrome. Speak a visit, review the record, confirm it, and find upcoming and overdue follow-ups. The public demo runs in the browser without API keys. A local SQLite backend is available for testing accounts and sync.

Hindi is available now. Maithili and Magahi are planned after testing.

[Open the live demo on GitHub Pages](https://manu-code-all.github.io/asha-saathi/)

![Asha Saathi home screen with the Hindi voice-entry action and follow-ups](docs/home.png)

![Asha Saathi workspace menu for patients, reminders, accounts, language, reporting, and support](docs/workspace.png)

Hackathon materials include the [six-slide pitch PDF](asha-saathi-pitch.pdf), [editable PowerPoint](asha-saathi-pitch.pptx), and [demo script](demo-script.md).

## Run

From this directory run `python server.py` and open `http://localhost:8000`. For a phone demo, open the GitHub Pages link in Android Chrome. Allow microphone access and check for a Hindi text-to-speech voice. Use **Type instead** when recognition is unavailable.

## Running with Docker

From the repository root, run:

```sh
docker compose up --build
```

Open [http://localhost:8000](http://localhost:8000).

To enable local demo sign-in, provision a worker account. The command asks for a passphrase without displaying it. Use a unique demo passphrase.

```sh
docker compose exec app python server.py --create-worker demo-worker
```

On the desktop without Docker, use `python server.py --create-worker demo-worker` instead. Sign in under **और → खाता और डेटा** and open **ऑफ़लाइन और सिंक**. You can manually save or restore a copy, or opt in to reconnect sync for this worker account. The app keeps an in-flight copy and retries while the signed-in page is open. Repeating the same upload leaves one server revision. A conflicting revision pauses the queue and preserves both copies. A confirmed restore replaces this browser's profiles, visits, and tasks. Clearing device data turns off automatic sync and keeps previously synced server copies. Docker persists server data in the `worker-data` volume.

## Pilot workspace

The **और** tab has patient profiles and history, rescheduling, language testing, reporting, and pilot support. Visits can link to a patient profile. After an initial online load, the service worker can open the cached app and typed entry works offline. Supported browsers can install the app from the browser menu. GitHub Pages serves the static demo. Account and sync controls activate when the local demo server is available.

**देखभाल और प्रोत्साहन** tracks user-entered dates for pregnancy, newborn visits, immunization and TB follow-ups, plus expected and paid incentive amounts. The demo sets no clinical schedule or official payment rate. **रिपोर्टिंग** downloads a generic visit CSV that omits names and free-text notes. Its columns still need to be mapped to a reporting format approved by the pilot partner.

### Field test plan

Recruit 5–10 ASHA workers with district partners. Ask each worker to record the same fictional visit in her usual register and in Asha Saathi. Alternate which method comes first. Record time to save, corrections, requests for help, whether Hindi speech and read-back worked, and whether a record could be recovered after disconnecting. Include a low-cost Android phone, background noise, a denied microphone permission, and a shared-phone scenario with fictional records. Ask workers to show their reporting template and how they reconcile incentives. Record which fields need an approved export mapping before testing live reporting.

## Demo script

1. Say “सुनीता देवी, सात महीने की गर्भवती, बीपी सामान्य, आयरन गोली दी, अगली मुलाकात आज।”
2. Listen to the read-back, tap the microphone again, and say “हाँ।”
3. Say “इस हफ़्ते किसकी मुलाकात है?” to hear and see this week's visits and the next visit after Sunday, if scheduled.
4. Try a weight of “500 किलो.” When asked to try again, say “तीन किलो.” After the read-back, say “नहीं, वजन चार किलो” to correct one field before confirming.

Dates such as “पंद्रह दिन बाद,” “अगले हफ्ते” (seven days from today), and “15 तारीख को” (the next calendar occurrence) are supported. The saved visits section also lets you erase all local records after confirmation.

## Limits

Browser recognition can require internet and can mishear speech. The parser supports a bounded Hindi vocabulary, mixed terms such as BP and iron, and common relative dates. The device determines available speech synthesis voices. Browser storage is specific to the device and site. Additional Indian languages, offline speech recognition, and government system integration are future work. Each language will be tested with speakers before rollout.

Chrome's speech recognition may send microphone audio to its speech service (Google on Chrome). Asha Saathi stores no audio. It saves the transcript as notes, structured fields, save time, and elapsed time from the first mic tap or typed submission to confirmation. The elapsed time includes pauses. Browser and local SQLite storage are unencrypted. Use fictional information. The local server is for a single-machine demo. Production identity, shared-device protection, approved consent and data-handling procedures, encrypted storage, offline speech, push notifications, additional languages, and government-system integration remain future work.

## Run regression tests

Run `node --test` from the repository root.
