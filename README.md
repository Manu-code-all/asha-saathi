# Asha Saathi

Asha Saathi is a planned voice-first mobile app for ASHA workers. **Starting in Bihar.** This Hindi-first mobile web prototype uses fictional visits and runs in Android Chrome. Speak a visit, review the record, confirm it, and find upcoming and overdue follow-ups. The app has no backend or API keys.

Hindi is available now. Maithili and Magahi are planned after testing.

[Open the live demo on GitHub Pages](https://manu-code-all.github.io/asha-saathi/)

![Hindi visit review screen with a fictional newborn visit](review-screen.png)

## Run

From this directory run `python -m http.server 8000` and open `http://localhost:8000`. For a phone, serve these files from an HTTPS static host and open it in Android Chrome. Allow microphone access and check for a Hindi text-to-speech voice. Use **Type instead** on devices where recognition is unavailable.

## Demo script

1. Say “सुनीता देवी, सात महीने की गर्भवती, बीपी सामान्य, आयरन गोली दी, अगली मुलाकात आज।”
2. Listen to the read-back, tap the microphone again, and say “हाँ।”
3. Say “इस हफ़्ते किसकी मुलाकात है?” to hear and see this week's visits and the next visit after Sunday, if scheduled.
4. Try a weight of “500 किलो.” When asked to try again, say “तीन किलो.” After the read-back, say “नहीं, वजन चार किलो” to correct one field before confirming.

Dates such as “पंद्रह दिन बाद,” “अगले हफ्ते” (seven days from today), and “15 तारीख को” (the next calendar occurrence) are supported. The saved visits section also lets you erase all local records after confirmation.

## Limits

Browser recognition can require internet and can mishear speech. The parser supports a bounded Hindi vocabulary, mixed terms such as BP and iron, and common relative dates. The device determines available speech synthesis voices. Browser storage is specific to the device and site. Additional Indian languages, offline speech recognition, and government system integration are future work. Each language will be tested with speakers before rollout.

Chrome's speech recognition may send microphone audio to its speech service (Google on Chrome). Asha Saathi stores no audio. It saves the transcript as notes, structured fields, save time, and elapsed time from the first mic tap or typed submission to confirmation. The elapsed time includes pauses. Browser storage is unencrypted. Use fictional information for this demo. The page needs to load before typed entry is available. There is no service worker, installable app, or offline sync queue.

## Run regression tests

Run `node --test` from the repository root.
