# SignCounter — ASL service counter (IRIS 5 Hackathon)

Deaf customers sign to a camera; staff read and hear plain English.
Staff tap a phrase (or type) and it shows huge on screen for the customer.
One screen, two directions — for cafés, clinics, pharmacies, counters.

## How it uses Sign-Speak
- `POST https://api.sign-speak.com/recognize-sign` with header `X-api-key`
- Body: `{ payload: <base64 video>, request_class: "BLOCKING", single_recognition_mode: true, model: "iris.5.glance" }`
  (model selectable: glimpse / glance / view / gaze), plus a context `hint`.
- Caption regions (text, start/end timestamps, log-confidence → %) are shown under the transcript.
- Transcript can be spoken aloud with the browser's speech synthesis.

## Try it
1. Open the demo link. Without a key it runs in **demo mode** (simulated transcript, clearly labelled).
2. For live IRIS 5: ⚙ API settings → paste a **public** Sign-Speak key
   (from client.sign-speak.com), or a proxy URL (see `worker/worker.js`,
   which keeps the key server-side as a Cloudflare secret).
3. Start camera → Record signing (landscape, natural speed, 1–2 sentences)
   or upload an ASL clip → **Translate with IRIS 5**.

## Run locally
```bash
cd app && npm install && npm run dev
```

## Privacy
Video stays on the device except the clip sent to Sign-Speak for recognition.
The API key is stored only in the browser's localStorage, or server-side in the proxy secret.

Built solo by Syahru Ilmi (Indonesia) for the IRIS 5 Hackathon, Dec 2026.
All code new during the submission period.
