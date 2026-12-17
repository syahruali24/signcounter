# SignCounter — ASL service counter (IRIS 5 Hackathon)

Deaf customers sign to a camera; staff read and hear plain English.
Staff tap a phrase (or type) and it shows huge on screen for the customer.
One screen, two directions — for cafés, clinics, pharmacies, counters.

## How it uses Sign-Speak
- `POST https://api.sign-speak.com/v1/sign/translations` with header `X-API-Key`
  (v1 API — portal keys do not work on the legacy `/recognize-sign` endpoint)
- Body: `{ model: "iris.5.glance", input: { data: <base64 video>, mime_type }, hint }`
  (model selectable: glimpse / glance / view / gaze). The API is async:
  POST returns `202 queued`, then poll `GET /v1/sign/translations/{id}`.
- Segments (text, start/end timestamps) and overall confidence are shown under the transcript.
- Transcript can be spoken aloud with the browser's speech synthesis.

## Try it
1. Open the demo link. Without a key it runs in **demo mode** (simulated transcript, clearly labelled).
2. For live IRIS 5: ⚙ API settings → paste a **publishable** Sign-Speak key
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
