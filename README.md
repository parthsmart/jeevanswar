# JeevanSwar

A Hindi-first, voice-enabled medicine diary and daily planner for seniors and families in India.

**[Download the signed Android prototype (v1.9)](https://github.com/parthsmart/jeevanswar-dawai-dost/releases/download/v1.9/JeevanSwar-1.9.apk)**

## Start the submission

From a fresh clone, run this command with Docker Compose installed and Docker running.

```sh
docker compose up --build
```

Open **http://localhost:3000**. The first build downloads the Node image and dependencies. No login, API key or .env file is required. The Today screen opens with Amma’s sample medicines. Local prescription reading, the prepared sample and reminder demo work without Gemini. To stop the app, run `docker compose down`.

## Try the prototype

- On **Today**, tap **Demo mode** to trigger a reminder, then mark it taken or snooze it.
- Open **Add prescription**, then **Open demo prescription** to view the prepared sample, compare handwriting and listen. Other photos go through review before saving.
- Open **Speak**, then **Try demo sentence** to review several proposed actions together. Typed input is available.
- **Connect** contains sample companion profiles. Family mode uses the diary on the same device.

## Run the web app

Use Node.js 22.12 or later. Run `npm ci`, then `npm run dev`. To enable Gemini, copy `.env.example` to `.env.local`, set the server-side key and restart. Local OCR and the prepared demo work offline after the production app is cached.

Run `npm test` for the model tests. Run `npm run build` and `npm run preview` to try the production web build. Deploy over HTTPS for PWA and microphone support. The generated worker in `dist/server/index.js` serves assets and the Gemini endpoint.

The Android WebView wrapper and native bridge are under `android/`. The signed installable APK is attached to the release.

