AI-LABGUARD — BROWSER-BASED PPE WEBCAM MONITORING

WHAT THE LIVE WEBCAM CHECKS
- Safety goggles / NO-Goggles
- Face mask / NO-Mask
- Gloves / NO-Gloves
- Hardhat / NO-Hardhat
- Safety vest / NO-Safety Vest
- The live webcam filters to the 10 PPE-worn / missing-PPE classes above. Person, fall and harness classes are excluded from PPE class selection.

HOW THE LIVE WEBCAM WORKS
- The website is served by the lightweight Flask app.
- When the dashboard opens, the browser starts preparing the ONNX PPE model (~43 MB, 896-pixel input) in the background before the camera is requested.
- The model file is saved in that browser's IndexedDB cache. Returning visits on the same browser profile can load the saved copy and warm up inference before the camera button is pressed.
- Each teammate/device/browser profile has its own local model cache. A first visit on a new device still needs an internet download.
- The camera itself does NOT turn on automatically. Each user must press the camera button and grant browser camera permission.
- ONNX Runtime Web runs inference in the visitor's browser using WebAssembly.
- Webcam frames are processed on the visitor's device. Frames are not uploaded to the Render server.
- Green boxes are model detections for PPE items; red boxes are model-predicted missing-PPE classes.
- The model uses class-specific thresholds and may miss PPE or produce false alerts. An empty frame result is NOT proof that PPE is compliant.

MODEL ATTRIBUTION AND LIMITATIONS
- Model: SafetyVision YOLOv8 PPE Detection v2 by ayushgupta7777.
- ONNX file: v2/best_896.onnx from https://huggingface.co/ayushgupta7777/safetyvision-yolov8
- Model card licence: AGPL-3.0. See MODEL-ATTRIBUTION.txt and the upstream model card before redistribution or modification.
- The upstream model was evaluated on construction/industrial PPE imagery, not on this laboratory webcam. Its published metrics are not a guarantee of performance in your lab.
- Detection of mask presence/absence is especially sensitive to face angle, resolution, lighting and occlusion.
- This academic prototype is for demonstration and human review only. It is not a certified safety system and must not be used as the sole basis for safety decisions.

ONE-TIME SETUP ON MAC
1. Extract the project ZIP or clone the GitHub repository.
2. Open the project folder in Finder.
3. Right-click start-mac.command and choose Open.
4. If macOS displays a security warning, choose Open in the confirmation dialog (do not disable Gatekeeper globally).
5. A Terminal window starts the lightweight Flask website and opens Chrome.
6. Open the AI Vision section and select Use laptop camera.
7. Allow Chrome camera access. Keep the browser online while the ONNX model and ONNX Runtime Web are downloaded.

NEXT TIME
- Run start-mac.command again, or reopen the public website.
- The dashboard preloads the AI model in the background. A saved IndexedDB model copy can avoid downloading the 43 MB file again on the same browser profile.
- Private browsing, clearing site data, browser storage eviction, or using a different device/browser can require another download.
- The model is downloaded by the browser, not by the Flask server.

IMPORTANT
- Do NOT use VS Code Live Server for this Flask edition.
- Do NOT double-click index.html.
- Local website: http://127.0.0.1:5000.
- Keep the Terminal window open while using the local website.
- Public website: https://ai-labguard.onrender.com/
- Render now serves the site only. It no longer loads PyTorch or runs YOLO inference, avoiding the previous 512 MB Render memory failure.
- The first visit on each device/browser profile may take time because the browser downloads an ONNX file of about 43 MB and warms up the model in the background.
- ONNX Runtime Web is loaded from jsDelivr; the ONNX model is loaded from Hugging Face. Internet access is required on first load.
- The browser must support WebAssembly. Use a recent Chrome or Edge browser for best compatibility.

PRIVACY
- Webcam frames are processed locally in the visitor's browser by ONNX Runtime Web. The frames are not sent to the Flask server or Render.
- The browser downloads the model file and ONNX Runtime library from their public hosting services.
- Obtain the camera user's permission before starting the webcam.

PUBLIC DEPLOYMENT (RENDER)
- GitHub repository: https://github.com/dhanishh29/AI-LABGUARD
- Build command: pip install -r requirements.txt
- Start command: gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 2 --timeout 300 app:app
- The free Render service only hosts the lightweight Flask page and static assets; PPE inference is performed in the visitor's browser.
