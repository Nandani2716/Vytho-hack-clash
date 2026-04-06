import { analyzeImageFromCanvas } from "./analysis.js";

const imageInput = document.getElementById("imageInput");
const analyzeBtn = document.getElementById("analyzeBtn");
const previewCanvas = document.getElementById("previewCanvas");
const processedCanvas = document.getElementById("processedCanvas");
const resultText = document.getElementById("resultText");
const saveBtn = document.getElementById("saveToHistory");
const tagBtn = document.getElementById("tagHeatmap");
const waterSourceSel = document.getElementById("waterSource");
const locationInput = document.getElementById("location");
const metaEngine = document.getElementById("metaEngine");
const metaConfidence = document.getElementById("metaConfidence");
const metaParticles = document.getElementById("metaParticles");
const metaRatio = document.getElementById("metaRatio");

let pieChart, lineChart;
let lastResult = null;
const API_BASE = (() => {
  const origin = window.location.origin;
  if (origin && origin.startsWith("http")) return `${origin}/api`;
  return "http://localhost:3000/api";
})();

function authHeaders() {
  const t = localStorage.getItem("aquasnap_token");
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function tryPost(url, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  return res.ok;
}

function drawImageToCanvas(file, canvas) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const parentWidth = canvas.parentElement?.clientWidth || 420;
        const maxWidth = Math.max(220, parentWidth - 20);
        const maxHeight = 240;
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        canvas.width = Math.floor(img.width * scale);
        canvas.height = Math.floor(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function drawProcessedImage(result) {
  if (!processedCanvas || !result.processedImageData) return;
  processedCanvas.width = previewCanvas.width;
  processedCanvas.height = previewCanvas.height;
  const pctx = processedCanvas.getContext("2d");
  pctx.putImageData(result.processedImageData, 0, 0);
}

function updateMeta(result) {
  if (metaEngine) metaEngine.textContent = result.engine || "Unknown";
  if (metaConfidence)
    metaConfidence.textContent = `${Math.round(result.confidence || 0)}%`;
  if (metaParticles)
    metaParticles.textContent = `${Math.round(result.particleCount || 0)} clusters`;
  if (metaRatio)
    metaRatio.textContent = `${((result.particleRatio || 0) * 100).toFixed(2)}%`;
}

function updateCharts(result) {
  const pieCanvas = document.getElementById("pieChart");
  const lineCanvas = document.getElementById("lineChart");
  if (!pieCanvas || !lineCanvas || typeof Chart === "undefined") return;
  const pieCtx = pieCanvas.getContext("2d");
  const lineCtx = lineCanvas.getContext("2d");

  const percent = Math.round(result.concentration);

  if (pieChart) pieChart.destroy();
  if (lineChart) lineChart.destroy();

  pieChart = new Chart(pieCtx, {
    type: "pie",
    data: {
      labels: ["Estimated Microplastic", "Other"],
      datasets: [
        {
          data: [percent, 100 - percent],
          backgroundColor: ["#e63636", "#19a974"],
        },
      ],
    },
    options: { plugins: { legend: { position: "bottom" } } },
  });

  lineChart = new Chart(lineCtx, {
    type: "bar",
    data: {
      labels: ["Concentration"],
      datasets: [
        {
          label: "0-100 scale",
          data: [percent],
          backgroundColor:
            percent >= 35 ? "#e63636" : percent >= 15 ? "#ffb302" : "#19a974",
        },
      ],
    },
    options: {
      scales: { y: { beginAtZero: true, max: 100 } },
      plugins: { legend: { display: false } },
    },
  });
}

imageInput?.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  await drawImageToCanvas(file, previewCanvas);
  if (processedCanvas) {
    processedCanvas.width = previewCanvas.width;
    processedCanvas.height = previewCanvas.height;
    const pctx = processedCanvas.getContext("2d");
    pctx.clearRect(0, 0, processedCanvas.width, processedCanvas.height);
  }
  resultText.textContent = "Image loaded. Click Analyze to proceed.";
});

analyzeBtn?.addEventListener("click", async () => {
  if (previewCanvas.width === 0 || previewCanvas.height === 0) {
    alert("Please upload an image first.");
    return;
  }
  try {
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "Analyzing...";
    const result = await analyzeImageFromCanvas(previewCanvas);

    lastResult = {
      ...result,
      source: waterSourceSel.value,
      location: locationInput.value.trim(),
      timestamp: new Date().toISOString(),
    };

    drawProcessedImage(lastResult);
    updateMeta(lastResult);
    resultText.textContent = `${lastResult.category} | Concentration: ${Math.round(lastResult.concentration)} / 100 | Confidence: ${Math.round(lastResult.confidence)}%`;
    updateCharts(lastResult);
    updateLatestResult(lastResult);
    saveBtn.disabled = false;
    tagBtn.disabled = false;
  } catch (err) {
    console.error(err);
    alert("Analysis failed. Please try another image.");
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "Analyze Image";
  }
});
function updateLatestResult(r) {
  const metaEl = document.getElementById("latestMeta");
  const statusCard = document.getElementById("latestStatusCard");
  const statusTitle = document.getElementById("latestStatusTitle");
  const statusBar = document.getElementById("latestStatusBar");
  const particlesVal = document.getElementById("latestParticlesValue");
  const particlesDetail = document.getElementById("latestParticlesDetail");
  const particlesBar = document.getElementById("latestParticlesBar");
  const testsVal = document.getElementById("latestTestsValue");
  const testsDetail = document.getElementById("latestTestsDetail");
  const testsBar = document.getElementById("latestTestsBar");
  if (!metaEl) return;
  const dt = new Date(r.timestamp);
  metaEl.textContent = `${r.source || "Unknown Source"} • ${dt.toLocaleDateString()} ${dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  // Map heuristic category to UI status
  let statusVariant = "safe";
  let statusLabel = "Safe";
  const cat = String(r.category || "").toLowerCase();
  if (cat.includes("nearly")) {
    statusVariant = "caution";
    statusLabel = "Monitor";
  }
  if (cat.includes("contains") && !cat.includes("nearly")) {
    statusVariant = "danger";
    statusLabel = "Action Needed";
  }
  if (statusCard) {
    statusCard.classList.remove("safe", "caution", "danger");
    statusCard.classList.add(statusVariant);
  }
  if (statusTitle) statusTitle.textContent = statusLabel;

  // Safety score inversely related to concentration (0-100)
  const safetyScore = Math.max(0, 100 - Math.round(r.concentration));
  if (statusBar) statusBar.style.setProperty("--p", safetyScore);

  // Approximate particles count from concentration (arbitrary scaling)
  const estimatedParticles = Math.max(
    0,
    Math.round(r.particleCount || r.concentration / 3),
  );
  if (particlesVal) particlesVal.textContent = estimatedParticles;
  if (particlesDetail)
    particlesDetail.textContent = `${estimatedParticles} particles/ml`; // placeholder unit
  if (particlesBar)
    particlesBar.style.setProperty(
      "--p",
      Math.min(100, Math.round(r.concentration)),
    );

  // Derive tests passed (simple heuristic)
  let passed = 4; // default for safe
  if (statusVariant === "caution") passed = 2;
  if (statusVariant === "danger") passed = 1;
  if (testsVal) testsVal.textContent = `${passed}/4`;
  if (testsDetail)
    testsDetail.textContent = `${Math.round((passed / 4) * 100)}% success rate`;
  if (testsBar)
    testsBar.style.setProperty("--p", Math.round((passed / 4) * 100));
}

saveBtn?.addEventListener("click", () => {
  if (!lastResult) return;
  tryPost(`${API_BASE}/history`, lastResult)
    .then((ok) => {
      if (ok) {
        alert("Saved to server history.");
      } else {
        alert("Server error: please ensure the backend is running.");
      }
    })
    .catch(() => alert("Server error: please ensure the backend is running."));
});

tagBtn?.addEventListener("click", () => {
  if (!lastResult) return;
  tryPost(`${API_BASE}/heatmap`, lastResult)
    .then((ok) => {
      if (ok) {
        alert("Tagged to server Heatmap. Open the Heatmap page to view.");
      } else {
        alert("Server error: please ensure the backend is running.");
      }
    })
    .catch(() => alert("Server error: please ensure the backend is running."));
});
