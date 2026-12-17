import argparse
import errno
import os
from html import escape
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPConnection
from pathlib import Path
from threading import Thread
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen
import webbrowser

from film_pulse import CATALOG, rank


STATIC = Path(__file__).with_name("static")
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/cooper.css": ("cooper.css", "text/css; charset=utf-8"),
    "/cooper.js": ("cooper.js", "text/javascript; charset=utf-8"),
    "/cooper-share.png": ("cooper-share.png", "image/png"),
    "/gargantua.webp": ("gargantua.webp", "image/webp"),
    "/gargantua.png": ("gargantua.png", "image/png"),
    "/favicon.svg": ("favicon.svg", "image/svg+xml"),
}
TMDB_API = "https://api.themoviedb.org/3"
TMDB_IMAGE = "https://image.tmdb.org/t/p"
TMDB_CACHE = {}


def tmdb_token():
    return os.environ.get("TMDB_BEARER_TOKEN", "").strip() or os.environ.get("TMDB_API_KEY", "").strip()


def tmdb_lookup(title, year, kind):
    token = tmdb_token()
    if not token:
        return {"configured": False, "found": False}
    media_type = "tv" if kind == "series" else "movie"
    cache_key = (title.casefold(), year, media_type)
    if cache_key in TMDB_CACHE:
        return TMDB_CACHE[cache_key]
    query = {"query": title, "include_adult": "false", "language": "en-US", "page": 1}
    query["first_air_date_year" if media_type == "tv" else "year"] = year
    headers = {
        "Accept": "application/json",
        "User-Agent": "Cooper/0.7 (local cinema recommendation prototype)",
    }
    if len(token) > 40 or token.count(".") == 2:
        headers["Authorization"] = f"Bearer {token}"
    else:
        query["api_key"] = token
    request = Request(f"{TMDB_API}/search/{media_type}?{urlencode(query)}", headers=headers)
    try:
        with urlopen(request, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, ValueError):
        return {"configured": True, "found": False}
    results = payload.get("results") or []
    if not results:
        result = {"configured": True, "found": False}
        TMDB_CACHE[cache_key] = result
        return result
    def year_distance(item):
        date = item.get("release_date") or item.get("first_air_date") or ""
        try:
            return abs(int(date[:4]) - year)
        except (TypeError, ValueError):
            return 9999
    match = min(
        results[:10],
        key=lambda item: (
            0 if (item.get("title") or item.get("name", "")).casefold() == title.casefold() else 1,
            year_distance(item),
        ),
    )
    result = {
        "configured": True,
        "found": bool(match.get("poster_path") or match.get("backdrop_path")),
        "id": match.get("id"),
        "media_type": media_type,
        "overview": match.get("overview") or "",
        "rating": match.get("vote_average"),
        "date": match.get("release_date") or match.get("first_air_date") or "",
        "poster": f"{TMDB_IMAGE}/w500{match['poster_path']}" if match.get("poster_path") else None,
        "backdrop": f"{TMDB_IMAGE}/w1280{match['backdrop_path']}" if match.get("backdrop_path") else None,
        "title": match.get("title") or match.get("name"),
    }
    TMDB_CACHE[cache_key] = result
    return result


def tmdb_search(query_text, kind=""):
    token = tmdb_token()
    if not token:
        return {"configured": False, "results": []}
    media_type = {"film": "movie", "series": "tv"}.get(kind, "multi")
    cache_key = ("search", query_text.casefold(), media_type)
    if cache_key in TMDB_CACHE:
        return TMDB_CACHE[cache_key]
    query = {"query": query_text, "include_adult": "false", "language": "en-US", "page": 1}
    headers = {
        "Accept": "application/json",
        "User-Agent": "Cooper/0.9 (local cinema recommendation prototype)",
    }
    if len(token) > 40 or token.count(".") == 2:
        headers["Authorization"] = f"Bearer {token}"
    else:
        query["api_key"] = token
    request = Request(f"{TMDB_API}/search/{media_type}?{urlencode(query)}", headers=headers)
    try:
        with urlopen(request, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, ValueError):
        return {"configured": True, "results": [], "error": True}
    results = []
    for item in payload.get("results") or []:
        item_type = item.get("media_type") or media_type
        if item_type not in ("movie", "tv"):
            continue
        date = item.get("release_date") or item.get("first_air_date") or ""
        try:
            year = int(date[:4])
        except (TypeError, ValueError):
            year = None
        results.append({
            "id": item.get("id"),
            "title": item.get("title") or item.get("name") or "Untitled",
            "year": year,
            "kind": "series" if item_type == "tv" else "film",
            "overview": item.get("overview") or "",
            "rating": item.get("vote_average"),
            "poster": f"{TMDB_IMAGE}/w342{item['poster_path']}" if item.get("poster_path") else None,
            "media_type": item_type,
        })
        if len(results) == 8:
            break
    result = {"configured": True, "results": results}
    TMDB_CACHE[cache_key] = result
    return result


def tmdb_details(tmdb_id, media_type):
    token = tmdb_token()
    if not token:
        return {"configured": False, "found": False}
    cache_key = ("details", tmdb_id, media_type)
    if cache_key in TMDB_CACHE:
        return TMDB_CACHE[cache_key]
    query = {"language": "en-US", "append_to_response": "credits"}
    headers = {
        "Accept": "application/json",
        "User-Agent": "Cooper/0.10 (local cinema recommendation prototype)",
    }
    if len(token) > 40 or token.count(".") == 2:
        headers["Authorization"] = f"Bearer {token}"
    else:
        query["api_key"] = token
    request = Request(f"{TMDB_API}/{media_type}/{tmdb_id}?{urlencode(query)}", headers=headers)
    try:
        with urlopen(request, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, ValueError):
        return {"configured": True, "found": False}
    credits = payload.get("credits") or {}
    crew = credits.get("crew") or []
    if media_type == "movie":
        creator = next((person.get("name") for person in crew if person.get("job") == "Director"), None)
        runtime = payload.get("runtime")
    else:
        creator = next((person.get("name") for person in payload.get("created_by") or []), None)
        runtimes = payload.get("episode_run_time") or []
        runtime = runtimes[0] if runtimes else None
    result = {
        "configured": True,
        "found": True,
        "title": payload.get("title") or payload.get("name"),
        "overview": payload.get("overview") or "",
        "date": payload.get("release_date") or payload.get("first_air_date") or "",
        "poster": f"{TMDB_IMAGE}/w500{payload['poster_path']}" if payload.get("poster_path") else None,
        "rating": payload.get("vote_average"),
        "vote_count": payload.get("vote_count"),
        "crew": list(dict.fromkeys(person.get("name") for person in crew if person.get("job") in ("Director", "Writer", "Screenplay", "Producer", "Director of Photography", "Original Music Composer") and person.get("name")))[:20],
        "runtime": runtime,
        "genres": [genre.get("name") for genre in payload.get("genres") or [] if genre.get("name")],
        "creator": creator,
        "cast": [person.get("name") for person in credits.get("cast") or [] if person.get("name")][:20],
    }
    TMDB_CACHE[cache_key] = result
    return result


def recommend(catalog, request):
    brief = request.get("brief")
    kind = request.get("kind") or None
    limit = request.get("limit")
    calmer = request.get("calmer", False)
    excluded = request.get("excluded", [])
    if not isinstance(brief, str) or not 0 < len(brief.strip()) <= 500:
        raise ValueError("Enter a viewing brief of up to 500 characters.")
    if kind not in (None, "film", "series"):
        raise ValueError("Choose movies, TV, or either.")
    if limit is not None and (type(limit) is not int or not 1 <= limit <= 600):
        raise ValueError("Enter a runtime between 1 and 600 minutes.")
    if type(calmer) is not bool or not isinstance(excluded, list) or len(excluded) > 30:
        raise ValueError("Invalid refinement.")
    if any(not isinstance(title, str) for title in excluded):
        raise ValueError("Invalid title exclusion.")
    if calmer:
        brief += " quiet calm"
    matches = rank(catalog, brief, avoid=("anxiety",) if calmer else (), max_minutes=limit, kind=kind, seen=excluded)
    if not matches:
        return {"pick": None}
    _, entry, traits = matches[0]
    pick = {key: value for key, value in entry.items() if key != "traits"}
    return {"pick": pick, "matches": traits}


class CooperHandler(BaseHTTPRequestHandler):
    def send_content(self, status, mime, body):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, status, body):
        self.send_content(status, "application/json; charset=utf-8", json.dumps(body).encode())

    def do_GET(self):
        parsed = urlsplit(self.path)
        if parsed.path == "/healthz":
            self.send_json(200, {"ok": True, "service": "cooper"})
            return
        if parsed.path == "/api/tmdb/details":
            params = parse_qs(parsed.query)
            id_text = (params.get("id") or [""])[0]
            media_type = (params.get("type") or [""])[0]
            try:
                tmdb_id = int(id_text)
            except ValueError:
                tmdb_id = 0
            if not 1 <= tmdb_id <= 999999999 or media_type not in ("movie", "tv"):
                self.send_json(400, {"error": "Invalid TMDB title."})
                return
            self.send_json(200, tmdb_details(tmdb_id, media_type))
            return
        if parsed.path == "/api/tmdb/search":
            params = parse_qs(parsed.query)
            query_text = (params.get("query") or [""])[0].strip()
            kind = (params.get("kind") or [""])[0]
            if not 2 <= len(query_text) <= 100 or kind not in ("", "film", "series"):
                self.send_json(400, {"error": "Enter a search of 2 to 100 characters."})
                return
            self.send_json(200, tmdb_search(query_text, kind))
            return
        if parsed.path == "/api/tmdb/lookup":
            params = parse_qs(parsed.query)
            title = (params.get("title") or [""])[0].strip()
            year_text = (params.get("year") or [""])[0]
            kind = (params.get("kind") or [""])[0]
            try:
                year = int(year_text)
            except ValueError:
                year = 0
            if not 1 <= len(title) <= 200 or not 1800 <= year <= 2100 or kind not in ("film", "series"):
                self.send_json(400, {"error": "Invalid TMDB lookup."})
                return
            self.send_json(200, tmdb_lookup(title, year, kind))
            return
        asset = ASSETS.get(parsed.path)
        if not asset:
            self.send_error(404)
            return
        filename, mime = asset
        body = (STATIC / filename).read_bytes()
        public_url = os.environ.get("COOPER_PUBLIC_URL", "").rstrip("/")
        if not public_url:
            host = self.headers.get("Host", "").split(":", 1)[0]
            if host and host not in {"127.0.0.1", "localhost", "0.0.0.0"}:
                public_url = f"https://{host}"
        if filename == "index.html":
            catalog = json.dumps(self.server.catalog).replace("<", "\\u003c")
            collections = json.dumps(self.server.collections).replace("<", "\\u003c")
            body = body.replace(b'id="cooper-catalog" type="application/json">[]', f'id="cooper-catalog" type="application/json">{catalog}'.encode())
            body = body.replace(b'id="cooper-collections" type="application/json">[]', f'id="cooper-collections" type="application/json">{collections}'.encode())
            if public_url:
                image = escape(f"{public_url}/cooper-share.png", quote=True)
                body = body.replace(b'content="/cooper-share.png"', f'content="{image}"'.encode())
        self.send_content(200, mime, body)

    def do_POST(self):
        if self.path != "/api/recommend":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8192:
                raise ValueError("Invalid request size.")
            request = json.loads(self.rfile.read(length))
            if not isinstance(request, dict):
                raise ValueError("Invalid viewing brief.")
        except (ValueError, UnicodeError):
            self.send_json(400, {"error": "The request could not be read."})
            return
        try:
            result = recommend(self.server.catalog, request)
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return
        self.send_json(200, result)


def open_browser(port):
    connection = HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        connection.request("GET", "/")
        ready = connection.getresponse().status == 200
    except OSError:
        ready = False
    finally:
        connection.close()
    if ready:
        webbrowser.open(f"http://127.0.0.1:{port}/")


def main():
    parser = argparse.ArgumentParser(description="Launch Cooper on this computer.")
    parser.add_argument("--host", default=os.environ.get("COOPER_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8765")))
    parser.add_argument("--open", action="store_true", help="Open Cooper in your browser when ready.")
    parser.add_argument("--free-port", action="store_true", help="Try another port if the requested port is occupied.")
    args = parser.parse_args()
    try:
        server = ThreadingHTTPServer((args.host, args.port), CooperHandler)
    except OSError as error:
        if not args.free_port or error.errno not in (errno.EADDRINUSE, 10048):
            raise
        server = ThreadingHTTPServer((args.host, 0), CooperHandler)
    with server:
        server.catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
        server.collections = json.loads(Path(__file__).with_name("collections.json").read_text(encoding="utf-8"))
        display_host = "127.0.0.1" if args.host in ("0.0.0.0", "::") else args.host
        print(f"Cooper is running at http://{display_host}:{server.server_port}", flush=True)
        if args.open:
            Thread(target=open_browser, args=(server.server_port,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
