# varadbidwai.com

Website for Varad Bidwai's astrology calls. A visitor asks a question at night, gives their birth details, watches their kundli being drawn, and books a free 15-minute call.

- `public/`: everything visitors see. `index.html` is the town, `desk.js` the desk and booking form, `kundli.js` the chart calculation, `call.html` the video room, `manage.html` moving or cancelling
- `admin.html`, `admin.js`: Varad's own panel (calls, people, times). He signs in with a link sent to his inbox
- `src/worker.js`: runs on Cloudflare for `/api/*` and the morning job. The routes are in `src/api`, the letters in `src/lib/mail.js`
- `supabase/migrations/`: the database
- `wrangler.jsonc`: Cloudflare settings. Secret keys are listed in `.env.example` and live only in Cloudflare

Test: `npm install`, then `npm test`. It runs the real worker against a private copy of the database, with pretend mail and video. `node test/panel.cjs` clicks through the panel in Chrome. `node test/ready.mjs` lists what must be filled in before launch.

Town data from GeoNames (CC BY 4.0). `astronomy.js` is Astronomy Engine (MIT).
