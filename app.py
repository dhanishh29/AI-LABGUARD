from flask import Flask, request, jsonify, send_from_directory
from ultralytics import YOLO
from huggingface_hub import hf_hub_download
import cv2, numpy as np, base64, threading, os

ROOT = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=ROOT, static_url_path="")
model = None
model_error = None
model_lock = threading.Lock()

def get_model():
    global model, model_error
    with model_lock:
        if model is None:
            try:
                weights = hf_hub_download(
                    repo_id="jashwanthpeddisetty0712/ppe-detection-yolov8m",
                    filename="best.pt"
                )
                model = YOLO(weights)
                model_error = None
            except Exception as exc:
                model_error = str(exc)
                raise
    return model

@app.get("/")
def home():
    return send_from_directory(ROOT, "index.html")

@app.post("/api/load")
def load():
    try:
        get_model()
        return jsonify({"ready": True})
    except Exception as exc:
        return jsonify({"ready": False, "error": str(exc)}), 500

@app.get("/api/status")
def status():
    return jsonify({"ready": model is not None, "error": model_error})

@app.post("/api/detect")
def detect():
    try:
        payload = request.get_json(force=True)
        raw = payload.get("image", "")
        if "," in raw:
            raw = raw.split(",", 1)[1]
        frame_bytes = base64.b64decode(raw)
        arr = np.frombuffer(frame_bytes, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            return jsonify({"error": "Could not decode webcam frame"}), 400
        detector = get_model()
        results = detector.predict(frame, imgsz=640, conf=0.25, verbose=False)
        output = []
        names = detector.names
        h, w = frame.shape[:2]
        # This deployment intentionally monitors only three PPE items:
        # safety goggles, gloves and face masks, including their NO- violation classes.
        supported_labels = {
            "goggles", "no-goggles",
            "gloves", "no-gloves",
            "mask", "no-mask",
        }
        for result in results:
            for box in result.boxes:
                cls_id = int(box.cls[0])
                name = names[cls_id] if isinstance(names, dict) else names[cls_id]
                normalized_name = str(name).strip().lower().replace("_", "-").replace(" ", "-")
                if normalized_name not in supported_labels:
                    continue
                x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
                output.append({
                    "label": str(name),
                    "confidence": float(box.conf[0]),
                    "x": x1 / w, "y": y1 / h,
                    "width": (x2-x1) / w, "height": (y2-y1) / h
                })
        return jsonify({"detections": output})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500

if __name__ == "__main__":
    # First run downloads the trained PPE weights; keep internet connected.
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)
