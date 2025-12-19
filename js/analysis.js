// Simple client-side image analysis for microplastic estimation
// Heuristic fallback; optionally uses a TensorFlow.js model if configured.

let tfModel = null;
let tfApi = null;
async function loadTfModelIfAvailable() {
  const modelUrl = localStorage.getItem('aquasnap_model_url') || window.AQUASNAP_MODEL_URL;
  if (!modelUrl || tfModel) return tfModel;
  try {
    // Dynamically load TF.js from CDN
    tfApi = await import('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js');
    // Try loading as a LayersModel first (from Keras)
    try {
      tfModel = await tfApi.loadLayersModel(modelUrl);
      tfModel.__kind = 'layers';
      return tfModel;
    } catch {}
    // Fallback: GraphModel
    tfModel = await tfApi.loadGraphModel(modelUrl);
    tfModel.__kind = 'graph';
    return tfModel;
  } catch (e) {
    console.warn('TF.js model unavailable, using heuristic.', e);
    tfModel = null;
    tfApi = null;
    return null;
  }
}

async function analyzeImageFromCanvas(canvas) {
  const maybeModel = await loadTfModelIfAvailable();
  if (maybeModel && tfApi) {
    // Prepare input tensor from canvas; resize to 224x224 for common backbones
    const input = tfApi.tidy(() => {
      const t = tfApi.browser.fromPixels(canvas).toFloat().div(255);
      return tfApi.image.resizeBilinear(t, [224, 224]).expandDims(0);
    });
    let out;
    try {
      if (maybeModel.__kind === 'layers' && maybeModel.predict) out = maybeModel.predict(input);
      else if (maybeModel.execute) out = maybeModel.execute({ 'input': input });
      else out = maybeModel.predict ? maybeModel.predict(input) : null;
    } catch (e) {
      console.warn('Model inference failed, using heuristic.', e);
    }
    if (out) {
      const data = out.dataSync ? out.dataSync() : await out.data();
      // Handle 1-class sigmoid, 2-class softmax, or 3-class softmax
      let containsProb = 0, nearlyProb = 0, safeProb = 0;
      if (data.length === 1) {
        containsProb = data[0];
        safeProb = 1 - containsProb;
      } else if (data.length === 2) {
        containsProb = data[1]; // assume [safe, contains]
        safeProb = data[0];
      } else if (data.length >= 3) {
        containsProb = data[0];
        nearlyProb = data[1];
        safeProb = data[2];
      }
      const probs = [containsProb, nearlyProb, safeProb];
      const idx = probs.indexOf(Math.max(...probs));
      const categories = ['Contains Microplastic', 'Nearly Contains Microplastic', 'Safe to Use'];
      const category = categories[idx] || (containsProb > 0.5 ? 'Contains Microplastic' : 'Safe to Use');
      const concentration = Math.round((containsProb * 0.7 + nearlyProb * 0.25) * 100);
      tfApi.dispose(out);
      tfApi.dispose(input);
      return { concentration, category, darkPixelCount: 0, totalCount: canvas.width * canvas.height };
    }
    tfApi.dispose(input);
  }

  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  let darkPixelCount = 0;
  let totalCount = width * height;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    // Convert to perceived luminance
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Heuristic: very dark specks may indicate particles
    if (lum < 40) darkPixelCount++;
  }

  const fraction = darkPixelCount / totalCount;
  // Scale to pseudo concentration in ppm (arbitrary)
  const concentration = Math.min(1, fraction * 50) * 100; // 0-100 scale

  let category;
  if (concentration >= 35) category = 'Contains Microplastic';
  else if (concentration >= 15) category = 'Nearly Contains Microplastic';
  else category = 'Safe to Use';

  return { concentration, category, darkPixelCount, totalCount };
}
export { analyzeImageFromCanvas };
