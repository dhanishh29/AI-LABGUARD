from flask import Flask, jsonify, send_from_directory
import os

ROOT = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=ROOT, static_url_path="")

@app.get("/")
def home():
    return send_from_directory(ROOT, "index.html")

@app.get("/api/status")
def status():
    # Inference now runs in the visitor's browser with ONNX Runtime Web.
    # The Render service only serves the website and static files.
    return jsonify({"ready": True, "inference": "browser"})

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)
