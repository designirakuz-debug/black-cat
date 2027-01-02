<img src="docs/icon.png" width="96" alt="">

# Black Cat

A black cat that lives on your Mac desktop and keeps you focused. It is a pomodoro timer: 45 minutes of work, 15 minutes of rest. Free.

<a href="https://github.com/designirakuz-debug/black-cat/releases/latest"><img src="docs/download.png" width="228" alt="Download for Mac"></a>

Needs macOS 13 or later. Works on both Intel and Apple Silicon Macs. First time? See [how to install](#install).

| | |
|---|---|
| ![It wakes up the first time you open it](docs/loader.png) | ![Click the cat to start](docs/start.png) |
| ![It reads while you work](docs/focus.png) | ![Click it again to pause or stop](docs/controls.png) |
| ![It tells you when time is up](docs/alert.png) | ![It rests on your break](docs/break.png) |

## What it does

- Says hello when you open it. The first time it wakes up in the middle of your screen and jumps to its corner, so you know where it lives. Lost it under your windows? Open Black Cat again and it comes out.
- Reads a book while you work, with the timer under its paws. It stays on top of your windows then, so drag it wherever it is not in the way.
- Tells you when time is up, and waits for your answer.
- Lies down and falls asleep on your break.
- Hunts your cursor when it comes close, and naps when nothing happens.
- Purrs when you click it (a real cat), and plays a soft harp when time is up.

Click the cat to start, pause or stop: while the timer runs, its bubble has a round button on each side. Drag it anywhere. Right-click it (or use the icon in the menu bar) to change the timer to 25/5 or 50/10, the cat size, or to switch the sounds or opening at login on and off.

Turn on **Healthy breaks** in its submenu, and the cat gives you one small thing to do on each break: a plank, crunches, a glass of water, jump rope, squats, a stretch, eye exercises or fresh air. Each one has its own switch.

No account and no tracking. It works offline.

## Install

1. Download the `.dmg` from [Releases](../../releases/latest), open it and drag **Black Cat** into **Applications**.
2. Open Black Cat from Applications. Your Mac will say it can't check the app. Close the message, and do not move the app to Trash.
3. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. You only do this once.

The message appears because the app is not notarized by Apple. If you prefer, read the code here and build it yourself. Apple explains the message [on this page](https://support.apple.com/en-us/102445).

To uninstall, quit the cat from its menu and move the app to Trash.

## Build it yourself

You need Apple's Command Line Tools (`xcode-select --install`).

```bash
./release.sh
```

The app and the `.dmg` appear in `dist/`. The app itself is `src/main.swift`, and the cat is drawn in `src/cat`. After changing the cat, rebuild its script first:

```bash
npx esbuild src/cat/entry.ts --bundle --format=iife --target=es2019 --outfile=src/web/cat.js
```

## License

The code is under the [MIT License](LICENSE). The cat (its drawings, animations and icon) is © ira.kuz, all rights reserved: please don't reuse it in other products. The purr is a real cat: [recording 0436 from BigSoundBank](https://bigsoundbank.com/cat-purr-s0436.html), CC0. The Inter font is under the [SIL Open Font License](src/web/Inter-LICENSE.txt).
