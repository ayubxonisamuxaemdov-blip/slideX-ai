# slideX AI
Telegram presentation Mini App with AI generation, editable slides, six themes, PPTX/PDF export and device-local history.

## Deploy
Create a Render web service from this repository (Node runtime). Build: `npm install`. Start: `npm start`. Set `BOT_TOKEN` from BotFather and `GEMINI_API_KEY` in Render Environment, not GitHub. Optionally set `GEMINI_MODEL`. Render supplies `RENDER_EXTERNAL_URL`; on other hosts set `PUBLIC_URL` to the HTTPS origin without trailing slash. The server attempts to register the Telegram webhook and menu button on startup. Check logs and `/health`, then open the bot in Telegram and send `/start`.

## Local
Node 20+; npm install; npm start. Telegram authentication requires a valid signed initData and public HTTPS origin for real bot testing.

## Limitations
Not yet deployed or integration-tested. Five generations per user/day in process memory (resets on restart), history in localStorage, six themes. Billing, admin, referrals, generated images and persistent storage are not implemented. PDF Cyrillic requires a Unicode font (set PDF_FONT if necessary). Gemini usage may incur charges. Never commit tokens or keys.
