# Cooper

Cooper is a cinematic discovery engine for people who want a recommendation with a point of view—not another popularity list. Describe a feeling, a place, a rhythm, or a question and Cooper connects it to a film or series from its editorial catalog.

**Live site:** https://cooper-6i0h.onrender.com

The current release combines an editorial recommendation ranker with TMDB-backed artwork and title context. The interface is designed around three habits: start from a mood, follow a connection, and save what you want to return to.

## What is included

- Mood-led recommendations for films and TV series
- Runtime and format filters, plus a calmer refinement
- TMDB poster, backdrop, synopsis, rating, credits, genres, and search
- Browse, Explore, Collections, Watchlist, and a film-constellation view
- Responsive editorial interface with keyboard-accessible search and controls
- Render-ready deployment with `/healthz` health checks and GitHub validation

Double-click `Start Cooper.cmd` to open Cooper in your default browser. Keep the launcher window open while using Cooper. It uses port 8765 when available and selects a free port when necessary. The browser keeps a separate watchlist for each port.

For a stable address and watchlist across restarts, run from PowerShell with Python 3.10 or later.

```powershell
Set-Location 'C:\Users\Mustafa Bhagat\Documents\Codex\Cooper'
python -B .\server.py
```

Open http://127.0.0.1:8765. The server binds to this computer. The watchlist is saved in your browser.

When hosting Cooper on a public domain, set `COOPER_PUBLIC_URL` to its public origin so link previews can resolve the share card. Social platforms need access to both the page and the image.

Try “A city at night. Less romance.” and then select **Make it calmer**. For a series, try “gentle comedy about friendship” and set the maximum to 35 minutes. The TV filter uses the premiere runtime.

The catalog contains 136 films and series with editorial notes and viewing context. The ranker in `film_pulse.py` uses editorial signals, runtime, format, calmer exclusions, and seen-title exclusions. The ordered selections in `collections.json` are maintained separately from automatic similarity matches. Collection pages are available through links such as `#collection/beyond-the-stars`.

Catalog identities and artwork references were checked against TMDB metadata, including a public TMDB metadata snapshot and the existing TMDB integration. Editorial notes and collection memberships are COOPER selections pending Film Pulse review. Similarity connections describe shared catalog traits and do not imply documented artistic influence.

## TMDB artwork

Cooper uses the TMDB API for poster and backdrop artwork through its local server proxy. Create a TMDB API Read Access Token, then set it in the same PowerShell window before launching Cooper:

```powershell
$env:TMDB_BEARER_TOKEN = "paste-your-tmdb-api-read-access-token-here"
python -B .\server.py --open
```

The token stays server-side and is never sent to the browser. If it is not configured, Cooper keeps its text-only fallback. With the token enabled, each dossier also receives TMDB's synopsis, rating, release year, runtime, genres, creator/director, cast line, and a direct TMDB link; global search can also find titles outside the pilot catalog. This product uses the TMDB API but is not endorsed or certified by TMDB.

## Deployment

Cooper listens on `127.0.0.1:8765` locally. A host can run the included `Procfile`; it supplies `PORT` and binds Cooper to `0.0.0.0`. The live Render service uses the same start command.

Configure these as private environment variables on the host:

- `TMDB_BEARER_TOKEN` — TMDB API Read Access Token
- `COOPER_PUBLIC_URL` — the public origin, used for social link previews

Never commit a token or a `.env` file. Use `/healthz` as the service health check. Render's free tier may sleep when idle; the first request after a quiet period can take a little longer.

## Checks

```powershell
python -m py_compile server.py film_pulse.py
node --check static/cooper.js
python -m unittest test_phase4
git diff --check
```
