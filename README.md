# varadbidwai.com

Website for Varad Bidwai's astrology calls. A visitor asks a question at night, gives their birth details, watches their kundli being drawn, and picks a free 15-minute call.

This is a working design. Nothing is booked, saved or sent yet.

- `index.html`: the town at night, the sunrise, and the page styles
- `desk.js`: the birth form, the pen that draws the chart, and the call times
- `kundli.js`: the chart calculation (Lahiri ayanamsa, mean Rahu, whole-sign houses)
- `places.js`: Indian towns from GeoNames (CC BY 4.0)
- `astronomy.js`: Astronomy Engine (MIT)

To run it, serve the folder with any static server, for example `python3 -m http.server`.
