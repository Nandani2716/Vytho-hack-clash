// Hybrid client-side analysis: classical vision pipeline + optional TF.js model.

const CATEGORY_LABELS = [
  "Contains Microplastic",
  "Nearly Contains Microplastic",
  "Safe to Use",
];

let tfModel = null;
let tfApi = null;
let modelLabels = null;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function normalize(values) {
  const sum = values.reduce((acc, v) => acc + v, 0) || 1;
  return values.map((v) => v / sum);
}

function labelKey(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("contain")) return "contains";
  if (s.includes("near") || s.includes("border")) return "nearly";
  if (s.includes("safe") || s.includes("clean")) return "safe";
  return "";
}

function categoryFromConcentration(concentration) {
  if (concentration >= 38) return CATEGORY_LABELS[0];
  if (concentration >= 18) return CATEGORY_LABELS[1];
  return CATEGORY_LABELS[2];
}

async function loadTfModelIfAvailable() {
  const modelUrl =
    localStorage.getItem("aquasnap_model_url") || window.AQUASNAP_MODEL_URL;
  if (!modelUrl || tfModel) return tfModel;

  try {
    tfApi =
      await import("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js");
    try {
      tfModel = await tfApi.loadLayersModel(modelUrl);
      tfModel.__kind = "layers";
    } catch {
      tfModel = await tfApi.loadGraphModel(modelUrl);
      tfModel.__kind = "graph";
    }
  } catch (e) {
    console.warn("TF.js model unavailable, using vision-only analysis.", e);
    tfModel = null;
    tfApi = null;
  }

  if (tfModel) {
    try {
      const labelsUrl = modelUrl.replace(/model\.json(?:\?.*)?$/, "labels.txt");
      const txt = await fetch(labelsUrl).then((r) => (r.ok ? r.text() : ""));
      modelLabels = txt
        ? txt
            .split(/[\n,]/)
            .map((x) => x.trim())
            .filter(Boolean)
        : null;
    } catch {
      modelLabels = null;
    }
  }

  return tfModel;
}

function mapModelProbs(rawData, labels) {
  const raw = Array.from(rawData || []);
  if (!raw.length) return null;

  let contains = 0;
  let nearly = 0;
  let safe = 0;

  if (raw.length === 1) {
    contains = clamp(raw[0], 0, 1);
    safe = 1 - contains;
    nearly = 0;
  } else if (raw.length === 2) {
    const keys = (labels || []).map(labelKey);
    if (keys[0] === "contains" || keys[1] === "safe") {
      contains = raw[0];
      safe = raw[1];
    } else {
      // Default to [safe, contains]
      safe = raw[0];
      contains = raw[1];
    }
  } else {
    const keys = (labels || []).map(labelKey);
    if (keys.length >= 3 && keys.some(Boolean)) {
      raw.forEach((v, i) => {
        const k = keys[i];
        if (k === "contains") contains = v;
        if (k === "nearly") nearly = v;
        if (k === "safe") safe = v;
      });
    } else {
      contains = raw[0] || 0;
      nearly = raw[1] || 0;
      safe = raw[2] || 0;
    }
  }

  const [c, n, s] = normalize([
    Math.max(contains, 0),
    Math.max(nearly, 0),
    Math.max(safe, 0),
  ]);
  return { contains: c, nearly: n, safe: s };
}

async function runModelInference(canvas) {
  const model = await loadTfModelIfAvailable();
  if (!model || !tfApi) return null;

  const input = tfApi.tidy(() => {
    const pixels = tfApi.browser.fromPixels(canvas).toFloat().div(255);
    return tfApi.image.resizeBilinear(pixels, [224, 224]).expandDims(0);
  });

  let out = null;
  let outTensor = null;
  try {
    if (model.__kind === "layers" && model.predict) {
      out = model.predict(input);
    } else if (model.executeAsync) {
      out = await model.executeAsync(input);
    } else if (model.execute) {
      out = model.execute({ input });
    } else if (model.predict) {
      out = model.predict(input);
    }

    if (!out) return null;

    if (Array.isArray(out)) outTensor = out[0];
    else if (out.dataSync || out.data) outTensor = out;
    else if (typeof out === "object") {
      const firstTensor = Object.values(out).find(
        (v) => v && (v.dataSync || v.data),
      );
      outTensor = firstTensor || null;
    }

    if (!outTensor) return null;

    const data = outTensor.dataSync
      ? outTensor.dataSync()
      : await outTensor.data();
    const probs = mapModelProbs(data, modelLabels);
    if (!probs) return null;

    const concentration = Math.round(
      clamp((probs.contains * 0.75 + probs.nearly * 0.4) * 100, 0, 100),
    );
    return {
      concentration,
      probs,
      confidence: Math.round(
        Math.max(probs.contains, probs.nearly, probs.safe) * 100,
      ),
      engine: "TF.js model",
    };
  } catch (e) {
    console.warn(
      "Model inference failed, falling back to vision-only analysis.",
      e,
    );
    return null;
  } finally {
    if (out) tfApi.dispose(out);
    tfApi.dispose(input);
  }
}

function simpleHeuristic(canvas) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const img = ctx.getImageData(0, 0, width, height).data;
  const totalPixels = width * height;
  let dark = 0;
  for (let i = 0; i < img.length; i += 4) {
    const lum = 0.2126 * img[i] + 0.7152 * img[i + 1] + 0.0722 * img[i + 2];
    if (lum < 45) dark++;
  }
  const particleRatio = dark / totalPixels;
  const concentration = Math.round(clamp(particleRatio * 450, 0, 100));
  return {
    concentration,
    category: categoryFromConcentration(concentration),
    confidence: 55,
    probabilities: {
      contains: concentration / 100,
      nearly: clamp(1 - Math.abs(concentration - 30) / 30, 0, 1) * 0.4,
      safe: 1 - concentration / 100,
    },
    particleCount: Math.round(dark / 25),
    particleRatio,
    totalCount: totalPixels,
    processedImageData: null,
    engine: "Fallback heuristic",
  };
}

function extractVisionFeatures(canvas) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  const source = ctx.getImageData(0, 0, width, height);
  const data = source.data;
  const totalPixels = width * height;

  let sum = 0;
  let sumSq = 0;
  const luminance = new Float32Array(totalPixels);
  const mask = new Uint8Array(totalPixels);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max - min;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luminance[p] = lum;
    sum += lum;
    sumSq += lum * lum;

    // Dark and low-saturation pixels are more likely to represent particles.
    if (lum < 120 && sat < 85) mask[p] = 1;
  }

  const mean = sum / totalPixels;
  const variance = Math.max(0, sumSq / totalPixels - mean * mean);
  const std = Math.sqrt(variance);
  const adaptiveThreshold = clamp(mean - std * 0.85, 18, 115);

  for (let i = 0; i < totalPixels; i++) {
    if (mask[i] === 1 && luminance[i] > adaptiveThreshold) mask[i] = 0;
  }

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  const componentAreas = [];
  let particlePixels = 0;

  const neighbors = (idx) => {
    const x = idx % width;
    const y = Math.floor(idx / width);
    const out = [];
    if (x > 0) out.push(idx - 1);
    if (x + 1 < width) out.push(idx + 1);
    if (y > 0) out.push(idx - width);
    if (y + 1 < height) out.push(idx + width);
    return out;
  };

  for (let i = 0; i < totalPixels; i++) {
    if (!mask[i] || visited[i]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    let area = 0;

    while (head < tail) {
      const idx = queue[head++];
      area++;
      const nbs = neighbors(idx);
      for (let k = 0; k < nbs.length; k++) {
        const n = nbs[k];
        if (mask[n] && !visited[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    if (area >= 2 && area <= 650) {
      componentAreas.push(area);
      particlePixels += area;
    }
  }

  const particleRatio = particlePixels / totalPixels;
  const componentCount = componentAreas.length;
  const densityPer10kPx = componentCount / (totalPixels / 10000);
  const concentration = Math.round(
    clamp(particleRatio * 950 + densityPer10kPx * 1.8, 0, 100),
  );

  const overlay = new ImageData(width, height);
  const out = overlay.data;
  for (let i = 0, p = 0; i < out.length; i += 4, p++) {
    const lum = luminance[p];
    const base = Math.round(lum * 0.8);
    if (mask[p]) {
      out[i] = 246;
      out[i + 1] = Math.min(190, base + 35);
      out[i + 2] = Math.min(145, base + 15);
    } else {
      out[i] = base;
      out[i + 1] = base;
      out[i + 2] = base;
    }
    out[i + 3] = 255;
  }

  return {
    concentration,
    category: categoryFromConcentration(concentration),
    confidence: Math.round(
      clamp(52 + std * 0.28 + Math.min(15, componentCount * 0.4), 55, 90),
    ),
    probs: normalize([
      concentration / 100,
      clamp(1 - Math.abs(concentration - 30) / 30, 0, 1) * 0.5,
      1 - concentration / 100,
    ]),
    particleCount: Math.round(componentCount),
    particleRatio,
    totalCount: totalPixels,
    processedImageData: overlay,
    engine: "Classical vision pipeline",
  };
}

async function analyzeImageFromCanvas(canvas) {
  let vision;
  try {
    vision = extractVisionFeatures(canvas);
  } catch (e) {
    console.warn("Vision pipeline failed, using fallback heuristic.", e);
    return simpleHeuristic(canvas);
  }
  const model = await runModelInference(canvas);

  if (!model) {
    return {
      concentration: vision.concentration,
      category: vision.category,
      confidence: vision.confidence,
      probabilities: {
        contains: vision.probs[0],
        nearly: vision.probs[1],
        safe: vision.probs[2],
      },
      particleCount: vision.particleCount,
      particleRatio: vision.particleRatio,
      totalCount: vision.totalCount,
      processedImageData: vision.processedImageData,
      engine: vision.engine,
    };
  }

  const contains = model.probs.contains * 0.8 + vision.probs[0] * 0.2;
  const nearly = model.probs.nearly * 0.8 + vision.probs[1] * 0.2;
  const safe = model.probs.safe * 0.8 + vision.probs[2] * 0.2;
  const [c, n, s] = normalize([contains, nearly, safe]);
  const concentration = Math.round(
    clamp(model.concentration * 0.8 + vision.concentration * 0.2, 0, 100),
  );

  const probs = [c, n, s];
  const idx = probs.indexOf(Math.max(...probs));

  return {
    concentration,
    category: CATEGORY_LABELS[idx],
    confidence: Math.round(
      clamp(model.confidence * 0.75 + vision.confidence * 0.25, 50, 99),
    ),
    probabilities: { contains: c, nearly: n, safe: s },
    particleCount: vision.particleCount,
    particleRatio: vision.particleRatio,
    totalCount: vision.totalCount,
    processedImageData: vision.processedImageData,
    engine: "Hybrid TF.js + vision",
  };
}

export { analyzeImageFromCanvas };
