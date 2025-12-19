# Microplastic Classifier Training (Aquasnap)

This trains a lightweight image classifier (MobileNetV2 transfer learning) to detect microplastics in photos. It exports a TensorFlow.js LayersModel that the website can load for in-browser inference.

## Folder layout

```
aquasnap/
  ml/
    train.py
    requirements.txt
  models/
    microplastic/           # output goes here (model.json, weights.bin)
  data/                     # you create this
    train/
      contains/             # images with visible microplastic
      safe/                 # images without microplastic
    val/
      contains/
      safe/
```

- You can add an optional `test/` split as well.
- Class names are taken from the subfolder names (two classes recommended: `contains`, `safe`).

## Setup (Windows PowerShell)

```powershell
# From the project root
Push-Location "c:\Users\Nandani Shukla\OneDrive\Desktop\vytoo\aquasnap"
python -m venv .venv; .\.venv\Scripts\Activate.ps1
pip install -U pip
pip install -r ml\requirements.txt
```

## Train

```powershell
# Place your images under data/train and data/val as shown above
python ml\train.py --data_dir data --epochs 10 --batch 16 --img 224 --export_dir models\microplastic
```

When done, you should see `models/microplastic/model.json` and `group*.bin` files.

## Wire the model into the site

The frontend already tries to load a TF.js model if configured. You have two options:

1) Automatic (recommended)
- Add this line in the browser console once (or we can set it permanently):

```js
localStorage.setItem('aquasnap_model_url', '/models/microplastic/model.json');
```
- Reload the dashboard and analyze an image.

2) Permanent (hard-coded)
- We can define `window.AQUASNAP_MODEL_URL = '/models/microplastic/model.json'` in a small script tag on `index.html`.

## Notes
- The loader supports both binary (sigmoid) and 2/3-class softmax outputs.
- Images are resized to 224×224 for the model; the original canvas is unaffected.
- If no model is found, the site falls back to the heuristic analyzer.
