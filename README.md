# Matter Insight Engine

AI-powered legal matter analysis. No build step required — pure ES modules loaded from CDN.

## Deploy to Render

1. Push this repo to GitHub
2. Create a new **Static Site** on [render.com](https://render.com)
3. Connect your GitHub repo
4. Set:
   - **Build command:** *(leave blank — nothing to build)*
   - **Publish directory:** `.`
5. Deploy

The `render.yaml` in this repo handles this automatically if you use **New → Blueprint**.

## Usage

1. Get a free Groq API key at [console.groq.com/keys](https://console.groq.com/keys)
2. Paste it into the API key field
3. Upload or paste your pleadings and defence documents
4. Click **Analyse matter**

## Tech

- Vanilla JS ES modules — no bundler, no build step
- D3 v7 (timeline + conflict graph) via CDN
- jsPDF + autotable (PDF export) via CDN
- PDF.js (PDF reading) via CDN
- Multi-model Groq routing: `llama-3.1-8b` → summarisation, `llama-3.3-70b` → analysis, `mixtral-8x7b` → chat
- localStorage persistence for matters and chat history

## Disclaimer

Machine-assisted draft only. Verify all outputs before relying on them.
