import { analyzeImageFromCanvas } from './analysis.js';

const imageInput = document.getElementById('imageInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const previewCanvas = document.getElementById('previewCanvas');
const resultText = document.getElementById('resultText');
const saveBtn = document.getElementById('saveToHistory');
const tagBtn = document.getElementById('tagHeatmap');
const waterSourceSel = document.getElementById('waterSource');
const locationInput = document.getElementById('location');

let pieChart, lineChart;
let lastResult = null;
// Use local server base to avoid mismatched ports with Live Server
const API_BASE = 'http://localhost:3000/api';

function authHeaders() {
  const t = localStorage.getItem('aquasnap_token');
  return t ? { 'Authorization': `Bearer ${t}` } : {};
}

async function tryPost(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  });
  return res.ok;
}

function drawImageToCanvas(file, canvas) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      // Fit to canvas width
      const maxWidth = canvas.parentElement.clientWidth - 20;
      const scale = Math.min(1, maxWidth / img.width);
      canvas.width = Math.floor(img.width * scale);
      canvas.height = Math.floor(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function updateCharts(result) {
  const pieCtx = document.getElementById('pieChart').getContext('2d');
  const lineCtx = document.getElementById('lineChart').getContext('2d');

  const percent = Math.round(result.concentration);

  if (pieChart) pieChart.destroy();
  if (lineChart) lineChart.destroy();

  pieChart = new Chart(pieCtx, {
    type: 'pie',
    data: {
      labels: ['Estimated Microplastic', 'Other'],
      datasets: [{
        data: [percent, 100 - percent],
        backgroundColor: ['#e63636', '#19a974'],
      }],
    },
    options: { plugins: { legend: { position: 'bottom' } } },
  });

  lineChart = new Chart(lineCtx, {
    type: 'bar',
    data: {
      labels: ['Concentration'],
      datasets: [{
        label: '0-100 scale',
        data: [percent],
        backgroundColor: percent >= 35 ? '#e63636' : percent >= 15 ? '#ffb302' : '#19a974',
      }],
    },
    options: {
      scales: { y: { beginAtZero: true, max: 100 } },
      plugins: { legend: { display: false } },
    },
  });
}

imageInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  drawImageToCanvas(file, previewCanvas);
  resultText.textContent = 'Image loaded. Click Analyze to proceed.';
});

analyzeBtn.addEventListener('click', () => {
  if (previewCanvas.width === 0 || previewCanvas.height === 0) {
    alert('Please upload an image first.');
    return;
  }
  const result = analyzeImageFromCanvas(previewCanvas);
  lastResult = {
    ...result,
    source: waterSourceSel.value,
    location: locationInput.value.trim(),
    timestamp: new Date().toISOString(),
  };
  resultText.textContent = `${lastResult.category} — Estimated concentration: ${Math.round(lastResult.concentration)} / 100`;
  updateCharts(lastResult);
  updateLatestResult(lastResult);
  saveBtn.disabled = false;
  tagBtn.disabled = false;
});
function updateLatestResult(r){
  const metaEl = document.getElementById('latestMeta');
  const statusCard = document.getElementById('latestStatusCard');
  const statusTitle = document.getElementById('latestStatusTitle');
  const statusBar = document.getElementById('latestStatusBar');
  const particlesVal = document.getElementById('latestParticlesValue');
  const particlesDetail = document.getElementById('latestParticlesDetail');
  const particlesBar = document.getElementById('latestParticlesBar');
  const testsVal = document.getElementById('latestTestsValue');
  const testsDetail = document.getElementById('latestTestsDetail');
  const testsBar = document.getElementById('latestTestsBar');
  if(!metaEl) return;
  const dt = new Date(r.timestamp);
  metaEl.textContent = `${r.source || 'Unknown Source'} • ${dt.toLocaleDateString()} ${dt.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`;

  // Map heuristic category to UI status
  let statusVariant = 'safe';
  let statusLabel = 'Safe';
  if(r.category.includes('nearly')){statusVariant='caution';statusLabel='Monitor';}
  if(r.category.includes('contains')){statusVariant='danger';statusLabel='Action Needed';}
  statusCard.classList.remove('safe','caution','danger');
  statusCard.classList.add(statusVariant);
  statusTitle.textContent = statusLabel;

  // Safety score inversely related to concentration (0-100)
  const safetyScore = Math.max(0, 100 - Math.round(r.concentration));
  statusBar.style.setProperty('--p', safetyScore);

  // Approximate particles count from concentration (arbitrary scaling)
  const estimatedParticles = Math.max(0, Math.round(r.concentration / 3));
  particlesVal.textContent = estimatedParticles;
  particlesDetail.textContent = `${estimatedParticles} particles/ml`; // placeholder unit
  particlesBar.style.setProperty('--p', Math.min(100, Math.round(r.concentration)));

  // Derive tests passed (simple heuristic)
  let passed = 4; // default for safe
  if(statusVariant==='caution') passed = 2;
  if(statusVariant==='danger') passed = 1;
  testsVal.textContent = `${passed}/4`;
  testsDetail.textContent = `${Math.round(passed/4*100)}% success rate`;
  testsBar.style.setProperty('--p', Math.round(passed/4*100));
}

saveBtn.addEventListener('click', () => {
  if (!lastResult) return;
  tryPost(`${API_BASE}/history`, lastResult).then(ok => {
    if (ok) {
      alert('Saved to server history.');
    } else {
      alert('Server error: please ensure the backend is running.');
    }
  }).catch(() => alert('Server error: please ensure the backend is running.'));
});

tagBtn.addEventListener('click', () => {
  if (!lastResult) return;
  tryPost(`${API_BASE}/heatmap`, lastResult).then(ok => {
    if (ok) {
      alert('Tagged to server Heatmap. Open the Heatmap page to view.');
    } else {
      alert('Server error: please ensure the backend is running.');
    }
  }).catch(() => alert('Server error: please ensure the backend is running.'));
});
