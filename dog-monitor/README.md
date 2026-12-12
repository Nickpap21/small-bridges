# 🐶 Dog Monitor

A small app that runs on your computer. It streams the computer's camera to your phone's browser and makes a guess at what your dog is doing and how it sounds.

- **Live video** (about 10 fps, with a timestamp)
- **Activity** from motion: sleeping, resting, moving a little, walking around, very active or playing
- **Sound** from the microphone: barking, whining, howling, or quiet
- **Mood guess** that combines the two (for example whining → "anxious or wants something")
- **Event log** with times ("14:02 Heard barking (6 barks in 10 s)")
- Password protected

> The activity and mood detection uses simple rules based on motion, loudness and pitch. It is not trained AI. Expect it to be roughly right, not exact. A TV or a person in the room will also set it off.

## 1. Run it on the computer

You need Python 3.9 or newer.

```bash
cd dog-monitor
pip install -r requirements.txt
DOG_PASSWORD=pick-a-password python app.py
```

On Windows (PowerShell), set the password first, then start the app:

```powershell
$env:DOG_PASSWORD="pick-a-password"; python app.py
```

- **macOS:** the first time, allow Terminal to use the **Camera** and **Microphone** (System Settings → Privacy & Security).
- **Linux:** if the microphone doesn't work, run `sudo apt install libportaudio2`.
- **Wrong camera?** Use `CAMERA_INDEX=1`.
- **Port 8000 busy?** Use `DOG_PORT=8080`.

Keep the computer from going to sleep while you are away.

## 2. Watch from your phone at home (same Wi-Fi)

Find your computer's local IP address:

- **Mac:** System Settings → Wi-Fi → Details
- **Windows:** run `ipconfig`
- **Linux:** run `hostname -I`

Then open `http://<that-ip>:8000` on your phone. Log in with any username and your password.

## 3. Watch from your phone when you're away

Use **Tailscale**. It's free for personal use and takes about 5 minutes to set up. It connects your phone and computer privately, so the app is never exposed to the open internet.

1. Install Tailscale on the computer (https://tailscale.com/download) and sign in.
2. Install the Tailscale app on your phone and sign in with the **same account**.
3. On the phone, with Tailscale turned on, open `http://<computer-name>:8000`. You can also use the computer's `100.x.x.x` address, which is shown in the Tailscale app.

This works over 4G/5G or any Wi-Fi, with no router setup. Tip: add the page to your home screen so it opens like an app.

**Alternative:** Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:8000`) gives you a public `https://….trycloudflare.com` link. The link changes each time and anyone who has it can reach the login page, so use a strong password. Don't open a port on your router for this.

## Ideas if you want more later

- Use a real dog detector (for example YOLO) to tell "dog not in view" apart from "dog is still"
- Push notifications for long barking or whining
- Live audio to the phone
- Save short clips when something happens
