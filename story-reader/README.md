# 📖 Story Reader · 故事阅读器

A web app built with **Next.js + TypeScript + TailwindCSS** that lets you upload PDF or TXT files and listen to them read aloud with full Chinese language support.

## Features

- 📄 **Upload** PDF and TXT files (drag & drop or click)
- 🔊 **Text-to-Speech** using the browser's built-in Web Speech API
- 🇨🇳 **Chinese support** — automatically selects available Chinese (zh-CN / zh-TW) voices
- ⏸ **Playback controls** — Play, Pause, Stop
- ⚡ **Speed control** — 0.5× to 2×
- 🎤 **Voice selector** — choose from available system voices
- ✨ **Sentence highlight** — highlights the current sentence being read

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Build

```bash
npm run build
npm start
```

## Tech Stack

| Tool | Version |
|------|---------|
| Next.js | 16 (App Router) |
| React | 19 |
| TypeScript | 5 |
| TailwindCSS | 4 |
| pdf-parse | 2 |

## How It Works

1. Upload a `.pdf` or `.txt` file via the drag-and-drop area
2. The file is sent to the `POST /api/extract` API route
   - TXT files are read directly as UTF-8 text
   - PDF files are parsed server-side with `pdf-parse`
3. The extracted text is displayed in the reading area
4. Click **播放** (Play) to start TTS playback using the browser's Web Speech API
5. The current sentence is highlighted as it is read aloud
