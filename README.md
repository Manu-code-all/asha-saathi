# Asha Saathi

Asha Saathi is a planned voice-first mobile app for ASHA workers. **Starting in Bihar.** This Hindi-first mobile web prototype uses fictional visits and runs in Android Chrome. Speak a visit, review the record, confirm it, and find upcoming and overdue follow-ups. The public demo keeps records in the current browser. A separately started local Docker demo can sync a copy to the signed-in worker's SQLite account.

Hindi is available now. Maithili and Magahi are planned after testing.

[Open the live demo on GitHub Pages](https://manu-code-all.github.io/asha-saathi/)

![Asha Saathi home screen with the Hindi voice-entry action and follow-ups](docs/home.png)

![Asha Saathi workspace menu for patients, reminders, accounts, language, reporting, and support](docs/workspace.png)

Hackathon materials include the [six-slide pitch PDF](asha-saathi-pitch.pdf), [editable PowerPoint](asha-saathi-pitch.pptx), and [demo script](demo-script.md).

## Run

For the static app, run `python -m http.server 8000` and open `http://localhost:8000`. For a phone demo, open the GitHub Pages link in Android Chrome and choose **भ्रमण दर्ज करें**. Use the mic beside a field, say only that answer, then choose **ठीक है**. You can type in the fields or use the answer chips. The **या बॉक्स में लिखकर भरें** section accepts typed answers for the chip groups. Allow microphone access and check for a Hindi text-to-speech voice if you want spoken input and read-back.

For the existing local account and sync demo, run `python server.py` instead or use Docker below.

The pregnancy question sets the visit category to **गर्भवती** or **अन्य**. Use **सुधारें** on the review screen to enter a more specific category such as **नवजात**, or to add an existing measurement such as weight.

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

Use **मरीज़** for patient profiles and history, **मुलाकातें** for follow-ups and rescheduling, and the header shortcut for **ऑफ़लाइन और सिंक**. Visits can link to a patient profile. After an initial online load and cache setup, the service worker can reopen the entire app, including the hero illustration, and typed entry works offline. Supported browsers can install it from the browser menu. Speech recognition can still require a connection. Worker sign-in and server sync are available through the local Docker demo.

**देखभाल और प्रोत्साहन** tracks pregnancy, newborn visits, immunization and TB follow-ups, plus expected and paid incentive amounts. For pregnancy or newborn visits, select a patient, enter a reference date, and enter day offsets from an approved schedule. The app calculates dates and shows open tasks due today or earlier. Schedules and official payment rates are supplied by the pilot partner. **रिपोर्टिंग** downloads a generic visit CSV that omits names and free-text notes. Its columns still need to be mapped to an approved reporting format.

Under **मुलाकातें → फ़ॉलो-अप और रिमाइंडर**, choose a time and download the calendar file. It contains one generic event per upcoming date with no patient names or health details. Notifications depend on the calendar app and its settings. Check an imported event's notification setting on the phone. Google Calendar supports file import from a computer. Calendar copies need to be updated if a visit changes. [Google Calendar import](https://support.google.com/calendar/answer/37118)

### Field test plan

Recruit 5–10 ASHA workers with district partners. Ask each worker to record the same fictional visit in her usual register and in Asha Saathi. Alternate which method comes first. Record time to save, corrections, requests for help, whether Hindi speech and read-back worked, and whether a record could be recovered after disconnecting. Include a low-cost Android phone, background noise, a denied microphone permission, and a shared-phone scenario with fictional records. Ask workers to show their reporting template and how they reconcile incentives. Record which fields need an approved export mapping before testing live reporting.

## Demo script

1. Open **भ्रमण दर्ज करें**. Tap the mic beside **मरीज़ का नाम**, say “सुनीता देवी,” and tap **ठीक है**. The sheet writes the answer to that field.
2. Choose **हाँ** for pregnancy. Tap the month mic and say “सात,” then tap **ठीक है**. Choose **सामान्य** for BP and **हाँ** for iron. Type “आज” or speak it into the date field and accept it.
3. Tap **जाँचें और सेव करें**. Review the read-back. Tap **हाँ, सेव करें** or tap the review mic and say “हाँ.”
4. Open **मुलाकातें** to check the saved visit. Use **सूची सुनें** or ask “इस हफ़्ते किसकी मुलाकात है?” with the mic there.
5. For a validation example, try “पंद्रह” for **कितने महीने?**. The form asks for a number from 1 to 9. Enter “सात” to continue.

Dates such as “पंद्रह दिन बाद,” “अगले हफ्ते” (seven days from today), and “15 तारीख को” (the next calendar occurrence) are supported. The saved visits section also lets you erase all local records after confirmation.

## Limits

Browser recognition can require internet and can mishear speech. The parser supports a bounded Hindi vocabulary, mixed terms such as BP and iron, and common relative dates. The device determines available speech synthesis voices. Browser storage is specific to the device and site. Additional Indian languages, offline speech recognition, and government system integration are future work. Each language will be tested with speakers before rollout.

Chrome's speech recognition may send microphone audio to its speech service (Google on Chrome). Asha Saathi stores no audio. It saves the transcript as notes, structured fields, save time, and elapsed time from the first mic tap or typed submission to confirmation. The elapsed time includes pauses. Browser and local SQLite storage are unencrypted, so use fictional information only. Before any real records are collected, require encrypted storage and transport, managed keys, approved consent and retention procedures, and worker access controls suitable for shared devices. The calendar export is available now. Native push notifications, offline speech, additional languages, and government-system integration remain future work.

## Run regression tests

Run `node --test` from the repository root.
