# Asha Saathi

Asha Saathi is a planned voice-first mobile app for ASHA workers across India. This Hindi-first mobile web prototype uses fictional visits and runs in Android Chrome. Speak a visit, review the spoken and written record, confirm it, and ask for follow-ups due through Sunday. Records stay in browser storage. The app has no backend or API keys.

## Run

From this directory run `python -m http.server 8000` and open `http://localhost:8000`. For a phone, serve these files from an HTTPS static host and open it in Android Chrome. Allow microphone access and check for a Hindi text-to-speech voice. Use **Type instead** on devices where recognition is unavailable.

## Demo script

1. Say “सुनीता देवी, सात महीने की गर्भवती, बीपी सामान्य, आयरन गोली दी, अगली मुलाकात आज।”
2. Listen to the read-back, tap the microphone again, and say “हाँ।”
3. Say “इस हफ़्ते किसकी मुलाकात है?” to hear and see the record. Using “आज” keeps it in the list on any recording day.
4. Try again without a next visit date and demonstrate the follow-up question. Use fictional patient information throughout.

## Limits

Browser recognition can require internet and can mishear speech. The parser supports a bounded Hindi vocabulary, mixed terms such as BP and iron, and common relative dates. The device determines available speech synthesis voices. Browser storage is specific to the device and site. Additional Indian languages, offline speech recognition, and government system integration are future work. Each language will be tested with speakers before rollout.
