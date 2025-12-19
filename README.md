# Aquasnap — Microplastic Detector Kit (Web)

Aquasnap is a simple, attractive website to upload experiment photos, analyze microplastic concentration, visualize results, and crowdsource a heatmap of India.

## Pages
- `index.html` — Dashboard: upload image, analyze, view charts, save history, tag heatmap.
- `heatmap.html` — Heatmap of India: Leaflet-based map showing tagged results from users.
- `learn.html` — Learn: vertically-arranged free content with purification methods and tips.
- `history.html` — History: local record of your past analyses (stored in `localStorage`).

## Features
- Client-side image analysis (heuristic via Canvas luminance) with 3 categories:
  - Contains Microplastic (red)
  - Nearly Contains Microplastic (yellow)
  - Safe to Use (green)
- Charts via Chart.js: Pie (estimated microplastic vs other) and Bar (0–100 concentration scale).
- Heatmap tagging saved in `localStorage` and visualized on a map of India with colored markers.
- Simple, responsive, full-screen UI with microplastic imagery.

## Run Locally
Use a local server (recommended for ES modules and map tiles).

### Option A: Python
```powershell
cd "c:\Users\Nandani Shukla\OneDrive\Desktop\vytoo\aquasnap"
python -m http.server 8080
# Open http://localhost:8080/index.html
```

### Option B: VS Code Live Server (Extension)
- Install "Live Server" extension.
- Right-click `index.html` → "Open with Live Server".

## Usage
1. On the Dashboard, upload a clear experiment photo.
2. Select the water source and enter `City, State` (e.g., `Pune, MH`).
3. Click "Analyze Image" to see the result and charts.
4. "Save to History" to track your tests locally.
5. "Tag to India Heatmap" to contribute to the community map.
6. Open `heatmap.html` to see your tagged location (known cities map to exact coords; otherwise a fallback inside India).

## Technical Notes
- Scripts:
  - `js/app.js` (ES module) imports `js/analysis.js`.
  - `js/heatmap.js`, `js/history.js` are regular scripts.
- Libraries loaded via CDN:
  - Chart.js for charts.
  - Leaflet + OpenStreetMap tiles for the map.
- Data persistence: `localStorage` keys `aquasnap_history` and `aquasnap_heatmap`.
- Geocoding: Simple city lookup (Delhi, Mumbai, Pune, etc.) + fallback jitter inside India bounds.

## Backend Server
Start the built-in server to enable shared history/heatmap across devices:

```powershell
cd "c:\Users\Nandani Shukla\OneDrive\Desktop\vytoo\aquasnap"
npm install
npm start
# Open http://localhost:3000/index.html
```

APIs:
- `GET/POST /api/history` — JSON array of history items
- `GET/POST /api/heatmap` — JSON array of heatmap items
Data stored in `data/history.json` and `data/heatmap.json`.

## TensorFlow.js Model (Optional)
Aquasnap can use a TF.js model if you provide a URL to a hosted model (GraphModel `.json`).

Set the model URL via either option:
- In browser devtools: `localStorage.setItem('aquasnap_model_url', 'https://your-host/model.json')`
- Or define `window.AQUASNAP_MODEL_URL = 'https://your-host/model.json'` in a small inline script before `js/app.js`.

Behavior:
- If a model is available, `js/analysis.js` loads TF.js from CDN and runs inference on the uploaded image.
- Expected output: class probabilities `[contains, nearly, safe]`.
- Fallback: heuristic analysis (dark pixel ratio) if TF.js/model not available.

## Model Integration (Future)
Replace the heuristic in `js/analysis.js` with your trained detector:
- TensorFlow.js: load a model and infer on the uploaded image rendered to Canvas.
- Backend API: POST the image to an API and return the category + concentration.

## Disclaimer
The current analysis is a heuristic for demo purposes and not a validated laboratory method. Use with care and confirm using appropriate testing protocols.
