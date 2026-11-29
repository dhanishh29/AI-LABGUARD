AI-LABGUARD — EASY MAC PPE DETECTION

WHAT THIS DOES
- Uses your Mac's built-in camera.
- Runs a local YOLO PPE model.
- Draws detection boxes and displays warnings for model classes such as NO-Goggles, NO-Gloves, NO-Hardhat and NO-Mask.
- Keeps the website and dashboard design.

ONE-TIME SETUP
1. Extract this ZIP.
2. Open the AI-LABGUARD-Website folder.
3. In Finder, right-click start-mac.command and choose Open.
4. If macOS displays a security warning, choose Open in the confirmation dialog (do not disable Gatekeeper globally).
5. A Terminal window will open, install dependencies, download the model, start the server and open Chrome automatically.
6. Allow camera access in Chrome when asked.

NEXT TIME
Double-click start-mac.command. If macOS blocks it again, right-click > Open.

IMPORTANT
- Do NOT use VS Code Live Server for this edition.
- Do NOT double-click index.html.
- The correct site opens at http://127.0.0.1:5000.
- Keep the Terminal window open while using the site; closing it stops the server.
- First run requires internet and can take several minutes.
- If Python 3.10–3.12 is missing, install it from python.org. The launcher will tell you.
- The model is a construction-PPE detector. It flags PPE categories including missing goggles, gloves, hardhat and mask. It is not trained to identify every laboratory hazard, lab coat, smoke, fire or chemical spill.
- Detection can miss items or generate false alerts depending on lighting, distance, angle and occlusion. Use as a project demonstration, not as a certified safety system.
- Video frames are processed on your Mac by the local server; the app does not send webcam frames to a cloud inference service.


PUBLIC DEPLOYMENT (RENDER)
1. Upload the contents of this folder to a GitHub repository (keep app.py, requirements.txt, render.yaml, index.html, script.js, style.css and images/ in the repository root).
2. In Render, choose New > Blueprint and connect the GitHub repository, or choose New > Web Service and use the commands below.
   Build command: pip install -r requirements.txt
   Start command: gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 2 --timeout 300 app:app
3. Render will provide a public HTTPS URL. The browser webcam API requires HTTPS or localhost.

IMPORTANT DEPLOYMENT LIMITATION
This application loads a YOLOv8m model through Hugging Face and performs inference on the Flask server. Render's Free web service has 512 MB RAM and 0.1 CPU, which is unlikely to be sufficient for reliable YOLOv8m inference. The page may deploy while model loading or detection fails due to memory limits. A larger paid instance or a smaller/optimized model may be needed. Free services also spin down after 15 minutes without traffic. Check current Render pricing before selecting a paid plan.

PRIVACY
When deployed, webcam frames are sent from each visitor's browser to the cloud Flask server for detection. This differs from the original local-only mode. Tell users this clearly and obtain their permission before camera use.
