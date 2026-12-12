"""
Dog Monitor - stream your computer's camera to your phone, with simple
automatic "what is the dog doing / how does it sound" detection.

Run:  python app.py           (then open the printed URL on your phone)
Env:  DOG_PASSWORD=secret     (login password, default: "woof" - change it!)
      DOG_PORT=8000           CAMERA_INDEX=0
"""
import os
import time
import threading
from collections import deque
from datetime import datetime

import cv2
import numpy as np
from flask import Flask, Response, jsonify, request

try:
    import sounddevice as sd
except Exception:  # PortAudio missing / no mic: run video-only
    sd = None

PASSWORD = os.environ.get("DOG_PASSWORD", "woof")
PORT = int(os.environ.get("DOG_PORT", "8000"))
CAMERA_INDEX = int(os.environ.get("CAMERA_INDEX", "0"))

app = Flask(__name__)
lock = threading.Lock()
state = {
    "activity": "starting…",
    "motion": 0.0,
    "sound": "quiet",
    "loudness": 0.0,
    "mood": "unknown",
    "camera_ok": False,
    "mic_ok": False,
}
events = deque(maxlen=100)
latest_jpeg = None


def log_event(text):
    stamp = datetime.now().strftime("%H:%M:%S")
    with lock:
        if events and events[0]["text"] == text:
            return  # don't spam the same event twice in a row
        events.appendleft({"time": stamp, "text": text})
    print(f"[{stamp}] {text}")


# --------------------------------------------------------------------------
# Video: capture frames + estimate activity from motion
# --------------------------------------------------------------------------
def placeholder_frame(msg):
    img = np.zeros((360, 640, 3), np.uint8)
    cv2.putText(img, msg, (30, 180), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
    return img


def classify_activity(motion_avg, still_for):
    if motion_avg < 0.3:
        return "sleeping / lying still" if still_for > 120 else "resting"
    if motion_avg < 3:
        return "moving a little"
    if motion_avg < 10:
        return "walking around"
    return "very active / playing"


def video_loop():
    global latest_jpeg
    cap = cv2.VideoCapture(CAMERA_INDEX)
    prev = None
    history = deque(maxlen=30)  # ~3 s of motion scores
    last_motion_time = time.time()
    last_activity = None
    while True:
        ok, frame = cap.read() if cap.isOpened() else (False, None)
        if not ok:
            with lock:
                state["camera_ok"] = False
                state["activity"] = "no camera"
            latest_jpeg = cv2.imencode(".jpg", placeholder_frame("Camera not available"))[1].tobytes()
            time.sleep(2)
            cap.release()
            cap = cv2.VideoCapture(CAMERA_INDEX)
            continue

        frame = cv2.resize(frame, (640, int(640 * frame.shape[0] / frame.shape[1])))
        gray = cv2.GaussianBlur(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (21, 21), 0)
        if prev is not None:
            diff = cv2.absdiff(prev, gray)
            moving = cv2.threshold(diff, 25, 255, cv2.THRESH_BINARY)[1]
            history.append(100.0 * np.count_nonzero(moving) / moving.size)  # % of pixels changing
        prev = gray

        motion = float(np.mean(history)) if history else 0.0
        if motion >= 0.3:
            last_motion_time = time.time()
        activity = classify_activity(motion, time.time() - last_motion_time)
        if activity != last_activity and last_activity is not None:
            log_event(f"Dog is {activity}")
        last_activity = activity

        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cv2.putText(frame, stamp, (10, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        latest_jpeg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])[1].tobytes()
        with lock:
            state.update(camera_ok=True, activity=activity, motion=round(motion, 2))
        time.sleep(0.1)  # ~10 fps is plenty and keeps CPU/bandwidth low


# --------------------------------------------------------------------------
# Audio: classify bark / whine / howl from loudness, pitch and duration
# --------------------------------------------------------------------------
SAMPLE_RATE = 16000
BLOCK = 1600  # 0.1 s


def audio_loop():
    if sd is None:
        log_event("Microphone support not installed - sound detection off")
        return
    loud_blocks = deque(maxlen=20)  # last 2 s: (is_loud, pitch, tonal)
    noise_floor = 0.01
    last_sound = "quiet"
    bark_times = deque(maxlen=20)
    clock = 0.0  # audio time in seconds (counted from blocks, not wall clock)

    def handle(block):
        nonlocal noise_floor, last_sound, clock
        clock += BLOCK / SAMPLE_RATE
        x = block[:, 0].astype(np.float32)
        rms = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
        # adapt to room noise when it's quiet
        if rms < noise_floor * 2:
            noise_floor = 0.98 * noise_floor + 0.02 * rms
        loud = rms > max(noise_floor * 4, 0.02)

        spec = np.abs(np.fft.rfft(x * np.hanning(len(x))))
        freqs = np.fft.rfftfreq(len(x), 1 / SAMPLE_RATE)
        band = (freqs > 200) & (freqs < 4000)
        pitch = float(freqs[band][np.argmax(spec[band])])
        # tonal = energy concentrated near one frequency (whine/howl), vs broadband (bark)
        flatness = float(np.exp(np.mean(np.log(spec[band] + 1e-9))) / (np.mean(spec[band]) + 1e-9))
        tonal = flatness < 0.15
        loud_blocks.append((loud, pitch, tonal))

        recent = list(loud_blocks)[-10:]  # last 1 s
        loud_run = 0
        for b in reversed(recent):
            if not b[0]:
                break
            loud_run += 1
        tonal_ratio = sum(1 for b in recent if b[0] and b[2]) / max(1, sum(1 for b in recent if b[0]))

        sound = "quiet"
        if loud and loud_run <= 4 and not tonal:
            sound = "barking"
            bark_times.append(clock)
        elif loud_run >= 6 and tonal_ratio > 0.5:
            sound = "whining" if pitch > 700 else "howling"
        elif loud:
            sound = "noise"
        # keep "barking" visible for a moment between barks
        if sound in ("quiet", "noise") and bark_times and clock - bark_times[-1] < 2:
            sound = "barking"

        with lock:
            state.update(sound=sound, loudness=round(min(1.0, rms * 10), 2), mic_ok=True)
        if sound != last_sound and sound in ("barking", "whining", "howling"):
            n = sum(1 for t in bark_times if clock - t < 10)
            extra = f" ({n} barks in 10 s)" if sound == "barking" and n > 3 else ""
            log_event(f"Heard {sound}{extra}")
        last_sound = sound

    while True:
        try:
            with sd.InputStream(channels=1, samplerate=SAMPLE_RATE, blocksize=BLOCK,
                                callback=lambda data, *_: handle(data.copy())):
                while True:
                    time.sleep(1)
        except Exception as e:
            with lock:
                state["mic_ok"] = False
            log_event(f"Microphone unavailable ({e.__class__.__name__}) - retrying in 10 s")
            time.sleep(10)


# --------------------------------------------------------------------------
# Mood: a rough guess combining sound + activity
# --------------------------------------------------------------------------
def guess_mood(activity, sound):
    if sound == "barking":
        return "alert / excited 🐕‍🦺" if "active" in activity or "walking" in activity else "alert – something got its attention 👀"
    if sound == "whining":
        return "anxious or wants something 🥺"
    if sound == "howling":
        return "lonely / calling for you 🐺"
    if "sleeping" in activity:
        return "calm, sleeping 😴"
    if "resting" in activity:
        return "relaxed 😌"
    if "playing" in activity:
        return "playful / energetic 🎾"
    if activity in ("moving a little", "walking around"):
        return "content, pottering about 🙂"
    return "unknown"


def mood_loop():
    last = None
    while True:
        with lock:
            mood = guess_mood(state["activity"], state["sound"])
            state["mood"] = mood
        if mood != last and last is not None and any(k in mood for k in ("anxious", "lonely")):
            log_event(f"Mood: {mood}")
        last = mood
        time.sleep(0.5)


# --------------------------------------------------------------------------
# Web
# --------------------------------------------------------------------------
@app.before_request
def require_password():
    auth = request.authorization
    if not auth or auth.password != PASSWORD:
        return Response("Login required", 401, {"WWW-Authenticate": 'Basic realm="Dog Monitor"'})


@app.route("/")
def index():
    return PAGE


@app.route("/stream")
def stream():
    def gen():
        while True:
            if latest_jpeg:
                yield b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + latest_jpeg + b"\r\n"
            time.sleep(0.1)
    return Response(gen(), mimetype="multipart/x-mixed-replace; boundary=frame")


@app.route("/snapshot.jpg")
def snapshot():
    return Response(latest_jpeg or b"", mimetype="image/jpeg")


@app.route("/status")
def status():
    with lock:
        return jsonify(state=dict(state), events=list(events)[:30])


PAGE = """<!doctype html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dog Monitor</title>
<style>
 body{margin:0;font-family:system-ui,sans-serif;background:#111;color:#eee}
 header{padding:12px 16px;font-size:20px;font-weight:600}
 img{width:100%;display:block;background:#000}
 .cards{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:12px}
 .card{background:#222;border-radius:10px;padding:10px}
 .card small{color:#999;display:block;margin-bottom:4px}
 .card b{font-size:17px}
 .wide{grid-column:1/-1}
 .bar{height:6px;background:#333;border-radius:3px;margin-top:6px}
 .bar div{height:100%;background:#4caf50;border-radius:3px;width:0}
 ul{list-style:none;margin:0;padding:0 12px 24px}
 li{padding:8px 0;border-bottom:1px solid #222}
 li span{color:#888;margin-right:8px;font-variant-numeric:tabular-nums}
 .warn{color:#f90}
</style></head><body>
<header>🐶 Dog Monitor</header>
<img src="stream" alt="live camera">
<div class="cards">
 <div class="card wide"><small>Mood (best guess)</small><b id="mood">…</b></div>
 <div class="card"><small>Doing</small><b id="activity">…</b></div>
 <div class="card"><small>Sound</small><b id="sound">…</b>
   <div class="bar"><div id="loud"></div></div></div>
</div>
<ul id="events"></ul>
<script>
async function tick(){
 try{
  const r = await fetch('status'); const d = await r.json(); const s = d.state;
  mood.textContent = s.mood;
  activity.textContent = s.camera_ok ? s.activity : 'camera offline';
  activity.className = s.camera_ok ? '' : 'warn';
  sound.textContent = s.mic_ok ? s.sound : 'mic off';
  sound.className = s.mic_ok ? '' : 'warn';
  loud.style.width = (s.loudness*100)+'%';
  events.innerHTML = d.events.map(e=>`<li><span>${e.time}</span>${e.text}</li>`).join('');
 }catch(e){ mood.textContent='connection lost – retrying…'; }
}
setInterval(tick, 1000); tick();
</script></body></html>"""


def main():
    for target in (video_loop, audio_loop, mood_loop):
        threading.Thread(target=target, daemon=True).start()
    if PASSWORD == "woof":
        print("!! Using default password 'woof'. Set DOG_PASSWORD to change it.")
    print(f"Dog Monitor running on http://0.0.0.0:{PORT}  (user: anything, password: {PASSWORD})")
    print("On your phone (same Wi-Fi) open http://<this-computer's-IP>:" + str(PORT))
    app.run(host="0.0.0.0", port=PORT, threaded=True)


if __name__ == "__main__":
    main()
