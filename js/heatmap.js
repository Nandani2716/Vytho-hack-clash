// Heatmap of India using Leaflet markers grouped by result category

function categoryColor(category) {
  if (category.includes('Contains')) return '#e63636';
  if (category.includes('Nearly')) return '#ffb302';
  return '#19a974';
}

async function initMap() {
  const map = L.map('map').setView([22.9734, 78.6569], 5); // India center
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  let heatData = [];
  const resData = await fetch('http://localhost:3000/api/heatmap');
  if (resData.ok) {
    heatData = await resData.json();
  } else {
    const info = L.popup()
      .setLatLng([22.9734, 78.6569])
      .setContent('Server unavailable. Please start the backend to view heatmap data.')
      .openOn(map);
    return;
  }
  if (heatData.length === 0) {
    const info = L.popup()
      .setLatLng([22.9734, 78.6569])
      .setContent('No community tags yet. Analyze on Dashboard and tag results here!')
      .openOn(map);
    return;
  }

  // Simple geocoding by city/state using a hardcoded map (fallback)
  const cityLookup = {
    'Delhi': [28.6139, 77.2090],
    'Mumbai': [19.0760, 72.8777],
    'Pune': [18.5204, 73.8567],
    'Bengaluru': [12.9716, 77.5946],
    'Chennai': [13.0827, 80.2707],
    'Kolkata': [22.5726, 88.3639],
    'Hyderabad': [17.3850, 78.4867],
    'Ahmedabad': [23.0225, 72.5714],
    'Jaipur': [26.9124, 75.7873],
    'Lucknow': [26.8467, 80.9462],
    'Bhopal': [23.2599, 77.4126],
    'Patna': [25.5941, 85.1376],
    'Nagpur': [21.1458, 79.0882],
    'Indore': [22.7196, 75.8577]
  };

  const cache = new Map();
  async function geocode(location) {
    const city = (location || '').split(',')[0].trim();
    if (cityLookup[city]) return cityLookup[city];
    if (cache.has(city)) return cache.get(city);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(city + ', India')}`;
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      const arr = await res.json();
      if (arr && arr[0]) {
        const coords = [parseFloat(arr[0].lat), parseFloat(arr[0].lon)];
        cache.set(city, coords);
        return coords;
      }
    } catch {}
    const lat = 8 + Math.random() * 22;
    const lng = 68 + Math.random() * 25;
    return [lat, lng];
  }

  for (const item of heatData) {
    const coords = await geocode(item.location);

    const color = categoryColor(item.category);
    const marker = L.circleMarker(coords, {
      radius: 8,
      color,
      fillColor: color,
      fillOpacity: 0.7
    }).addTo(map);

    marker.bindPopup(
      `<b>${item.location || 'Unknown Location'}</b><br/>`+
      `${item.source}<br/>`+
      `${item.category}<br/>`+
      `Concentration: ${Math.round(item.concentration)} / 100`
    );
  }

  // State-level aggregation summary + choropleth
  const stateAgg = {};
  for (const item of heatData) {
    const parts = (item.location || '').split(',');
    const state = (parts[1] || '').trim();
    if (!state) continue;
    if (!stateAgg[state]) stateAgg[state] = { count: 0, sum: 0 };
    stateAgg[state].count += 1;
    stateAgg[state].sum += (item.concentration || 0);
  }
  const stateAvgs = Object.fromEntries(Object.entries(stateAgg).map(([s,v]) => [s, Math.round(v.sum / v.count)]));
  const rows = Object.entries(stateAvgs)
    .map(([state, avg]) => ({ state, avg, count: stateAgg[state].count }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 10);
  const listEl = document.getElementById('stateList');
  if (listEl) {
    if (!rows.length) listEl.textContent = 'No state data yet.';
    else {
      listEl.innerHTML = rows
        .map(r => `<div>${r.state}: <strong>${r.avg}/100</strong> (n=${r.count})</div>`)
        .join('');
    }
  }

  // Load India states GeoJSON and color by avg
  try {
    const res = await fetch('assets/india-states.geojson');
    const gj = await res.json();
    const layer = L.geoJSON(gj, {
      style: feature => {
        const name = feature.properties && (feature.properties.NAME_1 || feature.properties.name || '').trim();
        const avg = stateAvgs[name] || 0;
        const fill = avg >= 35 ? '#e63636' : avg >= 15 ? '#ffb302' : avg > 0 ? '#19a974' : '#cfe0f5';
        return { color: '#8aa9c7', weight: 1, fillColor: fill, fillOpacity: 0.35 };
      },
      onEachFeature: (feature, lyr) => {
        const name = feature.properties && (feature.properties.NAME_1 || feature.properties.name || 'Unknown');
        const avg = stateAvgs[name] || 0;
        const cnt = (stateAgg[name] && stateAgg[name].count) || 0;
        lyr.bindPopup(`${name}: <strong>${avg}/100</strong> (n=${cnt})`);
      }
    }).addTo(map);
  } catch (e) {
    console.warn('India states GeoJSON not available or failed to load.', e);
  }
}

window.addEventListener('DOMContentLoaded', () => { initMap(); });
