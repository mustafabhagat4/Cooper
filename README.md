# Cooper

Cooper is a local movie and TV recommendation prototype.

Double-click `Start Cooper.cmd` to open Cooper in your default browser. Keep the launcher window open while using Cooper. It uses port 8765 when available and selects a free port when necessary. The browser keeps a separate watchlist for each port.

For a stable address and watchlist across restarts, run from PowerShell with Python 3.10 or later.

```powershell
Set-Location 'C:\Users\Mustafa Bhagat\Documents\Codex\Cooper'
python -B .\server.py
```

Open http://127.0.0.1:8765. The server binds to this computer. The watchlist is saved in your browser.

When hosting Cooper on a public domain, set `COOPER_PUBLIC_URL` to its public origin so link previews can resolve the share card. Social platforms need access to both the page and the image.

Try “A city at night. Less romance.” and then select **Make it calmer**. For a series, try “gentle comedy about friendship” and set the maximum to 35 minutes. The TV filter uses the premiere runtime.

The original catalog and ranker live in `catalog.json` and `film_pulse.py`. The current model ranks ten titles using editorial tags and a limited English vocabulary. Each recommendation links to its reference.

## TMDB artwork

Cooper uses the TMDB API for poster and backdrop artwork through its local server proxy. Create a TMDB API Read Access Token, then set it in the same PowerShell window before launching Cooper:

```powershell
$env:TMDB_BEARER_TOKEN = "paste-your-tmdb-api-read-access-token-here"
python -B .\server.py --open
```

The token stays server-side and is never sent to the browser. If it is not configured, Cooper keeps its text-only fallback. With the token enabled, each dossier also receives TMDB's synopsis, rating, release year, runtime, genres, creator/director, cast line, and a direct TMDB link; global search can also find titles outside the pilot catalog. This product uses the TMDB API but is not endorsed or certified by TMDB.

## Deployment readiness

Cooper listens on `127.0.0.1:8765` locally. A host can run the included `Procfile`; it supplies `PORT` and binds Cooper to `0.0.0.0`. Configure `TMDB_BEARER_TOKEN` and `COOPER_PUBLIC_URL` as private environment variables on the host. Never commit a token or a `.env` file. Use `/healthz` as the service health check.

