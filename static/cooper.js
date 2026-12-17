"use strict";

const byId = (id) => document.getElementById(id);
const form = byId("brief-form");
const feature = byId("feature");
const status = byId("status");
const storageKey = "cooper.watchlist.v1";
const catalog = (() => {
  try {
    const value = JSON.parse(byId("cooper-catalog").textContent);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
})();
let saved = [];
let pick = null;
let lastRequest = null;
let busy = false;
let browseFormat = "";
let exploreTrait = "";
const tmdbCache = new Map();
const tmdbPending = new Map();
const tmdbSearchCache = new Map();
const tmdbDetailsCache = new Map();
const tmdbDetailsPending = new Map();
let searchSequence = 0;
const artworkObserver = "IntersectionObserver" in window
  ? new IntersectionObserver((records) => records.forEach((record) => {
    if (!record.isIntersecting) return;
    artworkObserver.unobserve(record.target);
    hydrateArtwork(record.target.dataset.title, record.target);
  }), { rootMargin: "280px 0px" })
  : null;
const collections = (() => {
  try { return JSON.parse(byId("cooper-collections").textContent); } catch { return []; }
})();
const bySlug = new Map(catalog.map(entry => [entry.slug, entry]));
const byTmdb = new Map(catalog.map(entry => [entry.media_type + ":" + entry.id, entry]));
const collectionBySlug = new Map(collections.map(item => [item.slug, item]));
// Current TMDB poster paths for catalog artwork references that no longer resolve.
const posterCorrections = {
  "movie:10843": "https://image.tmdb.org/t/p/w342/8upjM945SVY99tu2Z8OG27Jd4m6.jpg",
  "movie:191714": "https://image.tmdb.org/t/p/w342/jSOiz1h97i3qwjZJXY8SeLvjPsl.jpg",
  "movie:49964": "https://image.tmdb.org/t/p/w342/xt7eYl1kFZO0ULyegrLLoNRw6DJ.jpg",
  "movie:62": "https://image.tmdb.org/t/p/w342/ve72VxNqjGM69Uky4WTo2bK6rfq.jpg",
  "movie:348": "https://image.tmdb.org/t/p/w342/vfrQk5IPloGg1v9Rzbh2Eg3VGyM.jpg",
  "movie:78": "https://image.tmdb.org/t/p/w342/63N9uy8nd9j7Eog2axPQ8lbr3Wj.jpg",
  "movie:329865": "https://image.tmdb.org/t/p/w342/pEzNVQfdzYDzVK0XqxERIw2x2se.jpg",
  "movie:157336": "https://image.tmdb.org/t/p/w342/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg",
  "movie:593": "https://image.tmdb.org/t/p/w342/pgqj7QoBPWFLLKtLEpPmFYFRMgB.jpg",
  "movie:1398": "https://image.tmdb.org/t/p/w342/1qhOyf5C4s9ZdvY8d5JDx9DFMeT.jpg",
  "movie:17431": "https://image.tmdb.org/t/p/w342/35IU0Mq0zFsN1mYwDGts5mKc77n.jpg",
  "movie:264660": "https://image.tmdb.org/t/p/w342/dmJW8IAKHKxFNiUnoDR7JfsK7Rp.jpg",
  "movie:603": "https://image.tmdb.org/t/p/w342/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg",
  "movie:1091": "https://image.tmdb.org/t/p/w342/tzGY49kseSE9QAKk47uuDGwnSCu.jpg",
  "movie:694": "https://image.tmdb.org/t/p/w342/uAR0AWqhQL1hQa69UDEbb2rE5Wx.jpg",
  "movie:419430": "https://image.tmdb.org/t/p/w342/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg",
  "movie:310131": "https://image.tmdb.org/t/p/w342/zap5hpFCWSvdWSuPGAQyjUv2wAC.jpg",
  "movie:242224": "https://image.tmdb.org/t/p/w342/qt3fqapeo94TfvMyld8P7gkpXLz.jpg",
  "movie:274": "https://image.tmdb.org/t/p/w342/uS9m8OBk1A8eM9I042bx8XXpqAq.jpg",
  "movie:807": "https://image.tmdb.org/t/p/w342/191nKfP0ehp3uIvWqgPbFmI4lv9.jpg",
  "movie:1949": "https://image.tmdb.org/t/p/w342/6YmeO4pB7XTh8P8F960O1uA14JO.jpg",
  "movie:949": "https://image.tmdb.org/t/p/w342/umSVjVdbVwtx5ryCA2QXL44Durm.jpg",
  "movie:769": "https://image.tmdb.org/t/p/w342/9OkCLM73MIU2CrKZbqiT8Ln1wY2.jpg",
  "movie:592": "https://image.tmdb.org/t/p/w342/dHqVBwcv1SGymOpUueRoKzcmdes.jpg",
  "movie:11423": "https://image.tmdb.org/t/p/w342/jcgUjx1QcupGzjntTVlnQ15lHqy.jpg",
  "movie:6977": "https://image.tmdb.org/t/p/w342/6d5XOczc226jECq0LIX0siKtgHR.jpg",
  "movie:275": "https://image.tmdb.org/t/p/w342/rt7cpEr1uP6RTZykBFhBTcRaKvG.jpg",
  "movie:120467": "https://image.tmdb.org/t/p/w342/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg",
  "movie:239": "https://image.tmdb.org/t/p/w342/hVIKyTK13AvOGv7ICmJjK44DTzp.jpg",
  "movie:137": "https://image.tmdb.org/t/p/w342/gCgt1WARPZaXnq523ySQEUKinCs.jpg",
  "movie:284": "https://image.tmdb.org/t/p/w342/hhSRt1KKfRT0yEhEtRW3qp31JFU.jpg",
  "movie:115": "https://image.tmdb.org/t/p/w342/3bv6WAp6BSxxYvB5ozKFUYuRA8C.jpg",
  "movie:773": "https://image.tmdb.org/t/p/w342/niNdhTpPHSgw22tK0PLjQMV640v.jpg",
  "movie:212778": "https://image.tmdb.org/t/p/w342/hyp8EXDmO4dSC8V6Q5jU7gD1kcg.jpg",
  "movie:37165": "https://image.tmdb.org/t/p/w342/vuza0WqY239yBXOadKlGwJsZJFE.jpg",
  "movie:1018": "https://image.tmdb.org/t/p/w342/x7A59t6ySylr1L7aubOQEA480vM.jpg",
  "movie:38": "https://image.tmdb.org/t/p/w342/5MwkWH9tYHv3mV9OdYTMR5qreIz.jpg",
  "movie:27205": "https://image.tmdb.org/t/p/w342/ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg",
  "movie:1600": "https://image.tmdb.org/t/p/w342/oqRyO9xrNBRaxqF9pCHHgLuaATx.jpg",
  "movie:797": "https://image.tmdb.org/t/p/w342/cl0HEZT8UfzLqaMrYTvGNHOfPYj.jpg",
  "movie:843": "https://image.tmdb.org/t/p/w342/8BgGbbWiLNhPtkMkN0gGTnbtvBv.jpg",
  "movie:11104": "https://image.tmdb.org/t/p/w342/43I9DcNoCzpyzK8JCkJYpHqHqGG.jpg",
  "movie:18329": "https://image.tmdb.org/t/p/w342/kO4KjUkQOfWSBw06Bdl7m6AlEP7.jpg",
  "movie:60243": "https://image.tmdb.org/t/p/w342/xQadpnoLokxzN3hRpCPbBGpxsiz.jpg",
  "movie:37903": "https://image.tmdb.org/t/p/w342/rb9FNjaJ2mtDJQD3CtPHrTpT8yO.jpg",
  "movie:290098": "https://image.tmdb.org/t/p/w342/dLlH4aNHdnmf62umnInL8xPlPzw.jpg",
  "movie:1417": "https://image.tmdb.org/t/p/w342/khBQ6nN5FLfg9XgPXIZDkABJjqo.jpg",
  "movie:25376": "https://image.tmdb.org/t/p/w342/dkeAwfZzwL3WvToydE3CXiY80E0.jpg",
  "movie:17295": "https://image.tmdb.org/t/p/w342/2p3AFtOHFvP6OeVMqlnL1zLKOqL.jpg",
  "movie:346": "https://image.tmdb.org/t/p/w342/lOMGc8bnSwQhS4XyE1S99uH8NXf.jpg",
  "movie:149": "https://image.tmdb.org/t/p/w342/neZ0ykEsPqxamsX6o5QNUFILQrz.jpg",
  "movie:2011": "https://image.tmdb.org/t/p/w342/aU8i2QAdTyRR1nYb36Gq51xXP8p.jpg",
  "movie:8885": "https://image.tmdb.org/t/p/w342/zQaCv7lKwHsh0YSHkt1QNjIOZ1c.jpg",
  "movie:10315": "https://image.tmdb.org/t/p/w342/bOVr292mwn3jxr1e0NmUPM1rcjo.jpg",
  "movie:10386": "https://image.tmdb.org/t/p/w342/k1Cv5CHJvqGWK1xJDUJz8DojFEy.jpg",
  "movie:10681": "https://image.tmdb.org/t/p/w342/hbhFnRzzg6ZDmm8YAmxBnQpQIPh.jpg",
  "movie:19542": "https://image.tmdb.org/t/p/w342/vPvpBWFWDvEXuQBkoYgA6A89GVp.jpg",
  "movie:147": "https://image.tmdb.org/t/p/w342/12PuU23kkDLvTd0nb8hMlE3oShB.jpg",
  "movie:426": "https://image.tmdb.org/t/p/w342/15uOEfqBNTVtDUT7hGBVCka0rZz.jpg",
  "movie:567": "https://image.tmdb.org/t/p/w342/ILVF0eJxHMddjxeQhswFtpMtqx.jpg",
  "movie:15": "https://image.tmdb.org/t/p/w342/sav0jxhqiH0bPr2vZFU0Kjt2nZL.jpg",
  "movie:599": "https://image.tmdb.org/t/p/w342/zt8aQ6ksqK6p1AopC5zVTDS9pKT.jpg",
  "movie:422": "https://image.tmdb.org/t/p/w342/23VIf7zNxAgaXwIlvzd3IvOd9sY.jpg",
  "movie:1675": "https://image.tmdb.org/t/p/w342/e5xDrSx6zDEUlMe2dWKGhv88PDZ.jpg",
  "movie:10403": "https://image.tmdb.org/t/p/w342/tZ3kDut2dhFVGkWNEn9xoCHCNAx.jpg",
  "movie:11216": "https://image.tmdb.org/t/p/w342/aRgPnx4aPS96f7CnhJH7IG5dN1A.jpg",
  "movie:153": "https://image.tmdb.org/t/p/w342/3jCLmYDIIiSMPujbwygNpqdpM8N.jpg",
  "movie:152601": "https://image.tmdb.org/t/p/w342/eCOtqtfvn7mxGl6nfmq4b1exJRc.jpg",
  "movie:655": "https://image.tmdb.org/t/p/w342/sP27Qm4THyRZyHjHYMfIDtJP6YE.jpg",
  "movie:8942": "https://image.tmdb.org/t/p/w342/cSe2AuFL6hL7EYd3jFAdsPtoaqS.jpg",
  "movie:1653": "https://image.tmdb.org/t/p/w342/qz2aBYT8CAiJYvX4fRZpJ5G0Oz1.jpg",
  "movie:1391": "https://image.tmdb.org/t/p/w342/aj3rqjab8jfc2fWmcS3H3c5qbur.jpg",
  "movie:5156": "https://image.tmdb.org/t/p/w342/fGvWNHxCaYX4UgnByZXytPjZRzP.jpg",
  "movie:15804": "https://image.tmdb.org/t/p/w342/3l8fOAwiN3N5n3hHnZ51eog7Zu2.jpg",
  "movie:25538": "https://image.tmdb.org/t/p/w342/mR8dSQZI8X6Z1NClJhFrtJp636z.jpg",
  "movie:490": "https://image.tmdb.org/t/p/w342/wcZ21zrOsy0b52AfAF50XpTiv75.jpg",
  "movie:967": "https://image.tmdb.org/t/p/w342/xLPpQlFWE12cbqNJQ5Vf4eJU8ij.jpg",
  "movie:947": "https://image.tmdb.org/t/p/w342/AiAm0EtDvyGqNpVoieRw4u65vD1.jpg",
  "movie:3175": "https://image.tmdb.org/t/p/w342/gZFoY1aL5x7AlfCbLPp3ysAmHt6.jpg",
  "movie:25188": "https://image.tmdb.org/t/p/w342/7NYePZc0lZrRomtmQsjOJMePTEb.jpg",
  "movie:8967": "https://image.tmdb.org/t/p/w342/l8cwuB5WJSoj4uMAsnzuHBOMaSJ.jpg",
  "movie:132344": "https://image.tmdb.org/t/p/w342/qbGKJmNUroDz75kh5Oafoall89e.jpg",
  "movie:194": "https://image.tmdb.org/t/p/w342/nSxDa3M9aMvGVLoItzWTepQ5h5d.jpg",
  "movie:376867": "https://image.tmdb.org/t/p/w342/qLnfEmPrDjJfPyyddLJPkXmshkp.jpg"
};
const topics = [
  ["quiet","A quiet evening"], ["visual","Visually extraordinary"], ["lonely","Stories about loneliness"],
  ["reality","Films that challenge reality"], ["romance","Complicated love stories"], ["sf","A different kind of science fiction"],
  ["horror","Horror"], ["journey","On the road"], ["filmmaking","Films about filmmaking"]
];
let collectionCategory = "";
let browseFilters = {};
let browseLimit = 24;
let pendingScroll = null;
let pendingBrowse = null;
let announcementTimer;
function announceInteraction(message) {
  const status = byId("interaction-status");
  status.textContent = message;
  status.classList.add("is-visible");
  clearTimeout(announcementTimer);
  announcementTimer = setTimeout(() => status.classList.remove("is-visible"), 2200);
}
function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function collectionEntries(item) { return item.films.map(id => bySlug.get(id)).filter(Boolean); }
function routeLink(text, href, className = "") {
  const link = el("a", text, className); link.href = href; return link;
}
function topicLink(text, href) { return routeLink(text, href, "topic-link"); }

function showStatus(message, tone = "") {
  status.dataset.tone = tone;
  status.textContent = message;
}

function artworkKey(entry) {
  return `${entry.title}::${entry.year}::${entry.kind}`;
}

function createArtwork(entry, className = "poster-frame") {
  const frame = document.createElement("div");
  frame.className = className;
  frame.dataset.state = "loading";
  frame.dataset.title = JSON.stringify(entry);
  frame.setAttribute("aria-label", `${entry.title} artwork`);
  frame.textContent = entry.title;
  queueMicrotask(() => artworkObserver ? artworkObserver.observe(frame) : hydrateArtwork(entry, frame));
  return frame;
}

const fetchQueue = [];
let activeFetches = 0;
function limitedFetch(url) {
  return new Promise((resolve, reject) => {
    const run = () => {
      activeFetches++;
      fetch(url).then(response => {
        if (!response.ok) throw new Error("Request failed");
        return response.json();
      }).then(resolve, reject).finally(() => {
        activeFetches--; fetchQueue.shift()?.();
      });
    };
    if (activeFetches < 4) run(); else fetchQueue.push(run);
  });
}
async function getTmdbData(entry) {
  if (entry.id && entry.media_type) {
    return { configured: true, found: true, id: entry.id, media_type: entry.media_type, poster: posterCorrections[entry.media_type + ":" + entry.id] || entry.poster, title: entry.title };
  }
  const key = artworkKey(entry);
  if (tmdbCache.has(key)) return tmdbCache.get(key);
  let request = tmdbPending.get(key);
  if (!request) {
    const params = new URLSearchParams({ title: entry.title, year: String(entry.year), kind: entry.kind });
    request = limitedFetch("/api/tmdb/lookup?" + params).catch(() => ({ found: false, error: true }));
    tmdbPending.set(key, request);
  }
  const result = await request;
  if (result.found) tmdbCache.set(key, result);
  tmdbPending.delete(key);
  return result;
}

async function hydrateArtwork(entryInput, frame, options = {}) {
  const entry = typeof entryInput === "string" ? JSON.parse(entryInput) : entryInput;
  const artwork = await getTmdbData(entry);
  if (!frame.isConnected) return;
  const source = options.backdrop ? artwork.backdrop || artwork.poster : artwork.poster;
  if (!source) {
    frame.dataset.state = "fallback";
    return;
  }
  const image = document.createElement("img");
  image.alt = `${entry.title} ${options.backdrop ? "backdrop" : "poster"}`;
  image.loading = options.backdrop ? "eager" : "lazy";
  image.decoding = "async";
  image.addEventListener("load", () => { frame.dataset.state = "ready"; }, { once: true });
  let retried = false;
  image.addEventListener("error", async () => {
    if (!retried && artwork.id) {
      retried = true;
      const details = await getTmdbDetails(artwork);
      if (details.poster && details.poster !== source && frame.isConnected) {
        image.src = details.poster;
        return;
      }
    }
    frame.dataset.state = "fallback";
    frame.replaceChildren(document.createTextNode(entry.title));
  });
  image.src = source;
  frame.replaceChildren(image);
  const card = frame.closest(".poster-card, .explore-card");
  const meta = card?.querySelector(".poster-meta");
  if (meta && entry.director) meta.textContent = entry.year + " · " + entry.director;
}

function renderTmdbContext(entry, artwork) {
  const context = byId("tmdb-context");
  if (!artwork?.configured || !artwork?.id) {
    context.hidden = true;
    return;
  }
  const overview = artwork.overview || "TMDB has no synopsis for this title yet.";
  byId("tmdb-overview").textContent = overview;
  const meta = [];
  if (Number.isFinite(artwork.rating) && artwork.rating > 0) meta.push(`TMDB ${artwork.rating.toFixed(1)} / 10`);
  if (artwork.date) meta.push(artwork.date.slice(0, 4));
  meta.push(artwork.media_type === "tv" ? "TV" : "Movie");
  byId("tmdb-meta").replaceChildren(...meta.map((value) => {
    const item = document.createElement("span");
    item.textContent = value;
    return item;
  }));
  const link = byId("tmdb-link");
  link.href = `https://www.themoviedb.org/${artwork.media_type}/${artwork.id}`;
  link.textContent = `Open ${entry.title} on TMDB ↗`;
  context.hidden = false;
}

async function getTmdbDetails(artwork) {
  if (!artwork?.id || !artwork.media_type) return { found: false };
  const key = `${artwork.media_type}:${artwork.id}`;
  if (tmdbDetailsCache.has(key)) return tmdbDetailsCache.get(key);
  let request = tmdbDetailsPending.get(key);
  if (!request) {
    const params = new URLSearchParams({ id: String(artwork.id), type: artwork.media_type });
    request = limitedFetch(`/api/tmdb/details?${params}`)
      .catch(() => ({ found: false }));
    tmdbDetailsPending.set(key, request);
  }
  const details = await request;
  if (details.found) tmdbDetailsCache.set(key, details);
  tmdbDetailsPending.delete(key);
  return details;
}

function renderTmdbDetails(artwork, details) {
  const node = byId("tmdb-details");
  if (!details?.found) {
    node.replaceChildren();
    return;
  }
  if (details.overview) byId("tmdb-overview").textContent = details.overview;
  if (details.rating > 0 && details.vote_count > 0) {
    const rating = el("span", "TMDB " + details.rating.toFixed(1) + " / 10");
    byId("tmdb-meta").prepend(rating);
  }
  const rows = [];
  if (Number.isFinite(details.runtime) && details.runtime > 0) {
    rows.push(`${details.runtime} min${artwork.media_type === "tv" ? " per episode" : ""}`);
  }
  if (details.creator) rows.push(`${artwork.media_type === "tv" ? "Created by" : "Directed by"} ${details.creator}`);
  if (details.genres?.length) rows.push(details.genres.join(" · "));
  if (details.cast?.length) rows.push(`Cast: ${details.cast.join(", ")}`);
  node.replaceChildren(...rows.map((value) => {
    const item = document.createElement("span");
    item.textContent = value;
    return item;
  }));
}

try {
  const stored = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  if (Array.isArray(stored)) {
    saved = stored.filter((entry) => entry && typeof entry.title === "string" && (Number.isInteger(entry.year) || entry.year === null));
  }
} catch {
  saved = [];
}

function sameTitle(a, b) {
  if (a.id && b.id) return a.id === b.id && a.media_type === b.media_type;
  return a.title === b.title && a.year === b.year && (!a.kind || !b.kind || a.kind === b.kind);
}

function syncBookmarks() {
  document.querySelectorAll(".poster-save").forEach(button => {
    const entry = button.cooperEntry;
    if (!entry) return;
    const active = isSaved(entry);
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", `${active ? "Remove" : "Add"} ${entry.title} ${active ? "from" : "to"} watchlist`);
    button.textContent = active ? "✓" : "+";
  });
}

function isSaved(entry) {
  return saved.some((item) => sameTitle(item, entry));
}

function renderWatchlist() {
  byId("saved-count").textContent = saved.length;
  byId("watchlist-count").textContent = `${saved.length} ${saved.length === 1 ? "title" : "titles"}`;
  byId("empty-watchlist").hidden = saved.length > 0;
  const rows = saved.map((item) => {
    const row = document.createElement("li");
    const catalogEntry = catalog.find((entry) => sameTitle(entry, item));
    const art = catalogEntry ? createArtwork(catalogEntry, "saved-art") : null;
    const copy = document.createElement("div");
    copy.className = "saved-copy";
    const label = document.createElement("span");
    label.className = "saved-title";
    const link = document.createElement("a");
    link.href = filmRoute(catalogEntry || item);
    link.textContent = item.title;
    label.append(link);
    const meta = document.createElement("span");
    meta.className = "saved-meta";
    meta.textContent = catalogEntry
      ? `${item.year} · ${catalogEntry.kind === "series" ? "TV series" : "Movie"} · ${catalogEntry.minutes} min`
      : `${item.year} · Saved title`;
    copy.append(label, meta);
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.type = "button";
    remove.setAttribute("aria-label", `Remove ${item.title}`);
    remove.addEventListener("click", () => toggleSaved(item));
    row.append(...(art ? [art] : []), copy, remove);
    return row;
  });
  byId("saved-items").replaceChildren(...rows);
  const active = Boolean(pick && isSaved(pick));
  byId("save").textContent = active ? "Saved" : "Save pick";
  byId("save").setAttribute("aria-pressed", String(active));
}

function toggleSaved(entry) {
  if (isSaved(entry)) {
    saved = saved.filter((item) => !sameTitle(item, entry));
  } else {
    saved.push({ title: entry.title, year: entry.year ?? null, kind: entry.kind, ...(entry.id ? { id: entry.id, media_type: entry.media_type } : {}) });
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    showStatus("Watchlist changes will last until you close this page.", "error");
  }
  renderWatchlist();
  syncBookmarks();
  announceInteraction(entry.title + (isSaved(entry) ? " added to watchlist." : " removed from watchlist."));
}

function catalogNeighbors(entry) {
  const catalogEntry = catalog.find((candidate) => candidate.title === entry.title && candidate.year === entry.year) ?? entry;
  const signalSource = catalogEntry.traits ?? {};
  return catalog.filter((candidate) => candidate.title !== entry.title || candidate.year !== entry.year).map((candidate) => {
    const shared = Object.keys(signalSource).reduce((score, trait) => score + ((signalSource[trait] && candidate.traits?.[trait]) ? Math.min(signalSource[trait], candidate.traits[trait]) : 0), 0);
    return { candidate, shared };
  }).sort((a, b) => b.shared - a.shared).filter(({ shared }) => shared > 0).slice(0, 3);
}

function filmRoute(entry) {
  return entry.id && entry.media_type
    ? `#film/tmdb/${entry.media_type}/${entry.id}`
    : `#film/catalog/${encodeURIComponent(entry.title)}/${entry.year ?? "unknown"}/${entry.kind || "film"}`;
}

function openCatalogEntry(entry) {
  const route = filmRoute(entry);
  if (location.hash === route) return;
  try { sessionStorage.setItem("cooper.return", JSON.stringify({ hash: location.hash || "#discover", scroll: window.scrollY, filters: browseFilters, format: browseFormat, limit: browseLimit, sort: byId("browse-sort").value })); } catch {}
  location.hash = route;
}

let detailSequence = 0;
async function renderFilmDetail(parts) {
  const sequence = ++detailSequence;
  const content = byId("detail-content");
  const relatedNode = byId("detail-related");
  const constellation = byId("constellation");
  constellation.hidden = true;
  byId("discover").append(constellation);
  content.replaceChildren();
  relatedNode.replaceChildren();
  let entry, artwork;
  if (parts[1] === "catalog") {
    let title;
    try { title = decodeURIComponent(parts[2] || ""); } catch { title = ""; }
    entry = catalog.find(item => item.title === title && String(item.year ?? "unknown") === parts[3] && item.kind === parts[4]);
  } else if (parts[1] === "tmdb" && ["movie", "tv"].includes(parts[2]) && /^\d+$/.test(parts[3] || "")) {
    entry = byTmdb.get(parts[2] + ":" + Number(parts[3]));
    if (entry) artwork = await getTmdbData(entry);
    else {
    artwork = { id: Number(parts[3]), media_type: parts[2], configured: true };
    content.textContent = "Loading title details…";
    const details = await getTmdbDetails(artwork);
    if (sequence !== detailSequence || !location.hash.startsWith("#film/")) return;
    if (details.found) {
      entry = { title: details.title, year: details.date ? Number(details.date.slice(0, 4)) : null, kind: parts[2] === "tv" ? "series" : "film", ...artwork };
    }
    }
  }
  if (!entry) {
    content.textContent = "This title could not be loaded. Try again or return to Browse.";
    const retry = document.createElement("button");
    retry.textContent = "Try again";
    retry.onclick = () => { tmdbDetailsCache.clear(); renderFilmDetail(parts); };
    content.append(" ", retry);
    return;
  }
  const layout = document.createElement("div");
  layout.className = "film-layout";
  const poster = document.createElement("div");
  poster.className = "detail-poster poster-frame";
  poster.textContent = entry.title;
  const info = document.createElement("div");
  info.className = "film-info";
  const heading = document.createElement("h1");
  heading.textContent = entry.title;
  heading.tabIndex = -1;
  const meta = document.createElement("p");
  meta.className = "film-meta";
  meta.textContent = [entry.year || "Year unknown", entry.kind === "series" ? "TV series" : "Film"].join(" · ");
  const save = document.createElement("button");
  save.className = "primary";
  const updateSave = () => {
    save.textContent = isSaved(entry) ? "✓ In watchlist" : "+ Watchlist";
    save.setAttribute("aria-pressed", String(isSaved(entry)));
  };
  updateSave();
  save.onclick = () => { toggleSaved(entry); updateSave(); };
  const facts = document.createElement("p");
  facts.className = "film-meta";
  const synopsis = document.createElement("p");
  synopsis.className = "film-synopsis";
  const credits = document.createElement("div");
  credits.className = "film-credits";
  info.append(heading, meta, facts, save, synopsis, credits);
  layout.append(poster, info);
  content.replaceChildren(layout);
  const localRelated = catalogNeighbors(entry);
  if (entry.reason) {
    const editorial = document.createElement("section");
    editorial.className = "detail-editorial";
    const label = document.createElement("h2");
    label.textContent = "Cooper’s notes";
    const note = document.createElement("p");
    note.textContent = entry.reason;
    editorial.append(label, note);
    if (entry.context) editorial.append(el("p", entry.context, "viewing-context"));
    info.append(editorial);
  }
  const resolved = artwork || await getTmdbData(entry);
  if (sequence !== detailSequence || !location.hash.startsWith("#film/")) return;
  const details = resolved?.id ? await getTmdbDetails(resolved) : {};
  if (sequence !== detailSequence || !location.hash.startsWith("#film/")) return;
  if (resolved?.poster || details.poster) {
    const image = document.createElement("img");
    image.src = details.poster || resolved.poster;
    image.alt = `${entry.title} poster`;
    image.decoding = "async";
    image.onerror = () => { poster.textContent = entry.title; };
    poster.replaceChildren(image);
  }
  const factsList = [];
  if (details.creator || entry.director) factsList.push(`${entry.kind === "series" ? "Created by" : "Directed by"} ${details.creator || entry.director}`);
  const minutes = details.runtime || entry.minutes;
  if (minutes) factsList.push(`${minutes} min${entry.kind === "series" ? " per episode" : ""}`);
  if ((details.genres || entry.genres)?.length) factsList.push((details.genres || entry.genres).join(", "));
  if (details.rating > 0 && details.vote_count > 0) factsList.push("TMDB " + details.rating.toFixed(1) + "/10");
  facts.textContent = factsList.join(" · ");
  synopsis.textContent = details.overview || resolved?.overview || "";
  synopsis.hidden = !synopsis.textContent;
  for (const [label, values] of [["Cast", details.cast], ["Crew", details.crew]]) {
    if (!values?.length) continue;
    const section = el("section", "", "credit-section");
    section.append(el("h2", label));
    const list = el("ul", "", "credit-list");
    [...new Set(values)].forEach(name => list.append(el("li", name)));
    if (values.length > 5) {
      const detailsList = el("details");
      detailsList.append(el("summary", "Show all " + label.toLowerCase()), list);
      section.append(detailsList);
    } else section.append(list);
    credits.append(section);
  }
  const memberships = collections.filter(c => c.films.includes(entry.slug));
  if (memberships.length) {
    const section = el("section", "", "credit-section");
    section.append(el("h2", "In collections"));
    const links = el("div", "", "topic-links");
    memberships.forEach(c => links.append(topicLink(c.title, "#collection/" + c.slug)));
    section.append(links); credits.append(section);
  }

  if (localRelated.length) {
    const title = document.createElement("h2");
    title.textContent = "Related films and series";
    const grid = document.createElement("div");
    grid.className = "detail-related-grid";
    grid.append(...localRelated.map(({ candidate }) => createPosterCard(candidate)));
    const mapButton = document.createElement("button");
    mapButton.type = "button";
    mapButton.className = "back-link";
    mapButton.textContent = "Explore connections";
    mapButton.onclick = () => {
      renderConstellation(entry, localRelated);
      constellation.hidden = false;
      byId("film-detail").append(constellation);
      constellation.scrollIntoView({ block: "start" });
    };
    relatedNode.append(title, grid, mapButton);
  }
}

function createPosterCard(entry, options = {}) {
  const card = document.createElement("article");
  card.className = options.className || "poster-card";
  const open = document.createElement("button");
  open.type = "button";
  open.className = "poster-open";
  open.setAttribute("aria-label", `Open ${entry.title}, ${entry.year}`);
  open.append(createArtwork(entry));
  const title = document.createElement("span");
  title.className = "poster-title";
  title.textContent = entry.title;
  const meta = document.createElement("span");
  meta.className = "poster-meta";
  meta.textContent = [entry.year || "Year unknown", entry.director].filter(Boolean).join(" · ");
  open.append(title, meta);
  open.addEventListener("click", () => openCatalogEntry(entry));
  card.append(open);
  if (options.save !== false) {
    const save = document.createElement("button");
    save.type = "button";
    save.className = "poster-save";
    save.cooperEntry = entry;
    save.setAttribute("aria-label", `${isSaved(entry) ? "Remove" : "Add"} ${entry.title} ${isSaved(entry) ? "from" : "to"} watchlist`);
    save.setAttribute("aria-pressed", String(isSaved(entry)));
    save.textContent = isSaved(entry) ? "✓" : "+";
    save.addEventListener("click", () => {
      toggleSaved(entry);
      save.setAttribute("aria-pressed", String(isSaved(entry)));
      save.setAttribute("aria-label", `${isSaved(entry) ? "Remove" : "Add"} ${entry.title} ${isSaved(entry) ? "from" : "to"} watchlist`);
      save.textContent = isSaved(entry) ? "✓" : "+";
    });
    card.append(save);
  }
  if (options.reason && entry.reason) {
    const reason = document.createElement("p");
    reason.className = "poster-reason";
    reason.textContent = entry.reason;
    card.append(reason);
  }
  return card;
}

function renderConstellation(entry, related = catalogNeighbors(entry)) {
  const svg = byId("constellation-map-svg");
  const list = byId("constellation-list");
  const namespace = "http://www.w3.org/2000/svg";
  svg.replaceChildren();
  list.replaceChildren();
  const center = { x: 400, y: 210 };
  const positions = [{ x: 150, y: 95 }, { x: 650, y: 100 }, { x: 650, y: 320 }];
  const namespaceElement = (tag, attrs) => {
    const node = document.createElementNS(namespace, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };
  for (const radius of [82, 145, 205]) {
    svg.append(namespaceElement("ellipse", { cx: center.x, cy: center.y, rx: radius * 1.5, ry: radius * .72, class: "constellation-orbit" }));
  }
  const label = (value, limit = 18) => value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
  for (const [index, { candidate }] of related.entries()) {
    const position = positions[index];
    const line = document.createElementNS(namespace, "line");
    line.setAttribute("x1", center.x);
    line.setAttribute("y1", center.y);
    line.setAttribute("x2", position.x);
    line.setAttribute("y2", position.y);
    line.setAttribute("class", "constellation-line");
    line.setAttribute("pathLength", "1");
    line.dataset.index = index;
    svg.append(line);
    const node = document.createElementNS(namespace, "circle");
    node.setAttribute("cx", position.x);
    node.setAttribute("cy", position.y);
    node.setAttribute("r", "25");
    node.setAttribute("class", "constellation-node");
    node.dataset.index = index;
    svg.append(node);
    const text = document.createElementNS(namespace, "text");
    text.setAttribute("x", position.x);
    text.setAttribute("y", position.y + 54);
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("class", "constellation-label");
    text.textContent = label(candidate.title);
    svg.append(text);
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = candidate.title;
    const meta = document.createElement("small");
    const shared = Object.keys(entry.traits || {}).filter(key => candidate.traits?.[key]).slice(0, 3);
    meta.textContent = `${candidate.year} · ${candidate.kind === "series" ? "Series" : "Film"}${shared.length ? " · " + shared.join(", ") : ""}`;
    button.addEventListener("click", () => {
      openCatalogEntry(candidate);
    });
    const select = active => {
      svg.querySelectorAll("[data-index]").forEach(element => {
        element.classList.toggle("is-selected", active && element.dataset.index === String(index));
      });
    };
    button.addEventListener("focus", () => select(true));
    button.addEventListener("blur", () => select(false));
    button.addEventListener("pointerenter", () => select(true));
    button.addEventListener("pointerleave", () => { if (document.activeElement !== button) select(false); });
    item.append(button, meta);
    list.append(item);
  }
  const centerNode = document.createElementNS(namespace, "circle");
  centerNode.setAttribute("cx", center.x);
  centerNode.setAttribute("cy", center.y);
  centerNode.setAttribute("r", "48");
  centerNode.setAttribute("class", "constellation-node constellation-node--center");
  svg.append(centerNode);
  const centerText = document.createElementNS(namespace, "text");
  centerText.setAttribute("x", center.x);
  centerText.setAttribute("y", center.y + 76);
  centerText.setAttribute("text-anchor", "middle");
  centerText.setAttribute("class", "constellation-label constellation-label--center");
  centerText.textContent = label(entry.title);
  svg.append(centerText);
}

function renderPick(entry, traits = []) {
  byId("discover").append(byId("constellation"));
  pick = entry;
  hydrateArtwork(entry, byId("pick-art"));
  getTmdbData(entry).then((artwork) => {
    if (pick !== entry) return;
    renderTmdbContext(entry, artwork);
    getTmdbDetails(artwork).then((details) => { if (pick === entry) renderTmdbDetails(artwork, details); });
  });
  const catalogEntry = catalog.find((candidate) => candidate.title === entry.title && candidate.year === entry.year) ?? entry;
  byId("pick-title").textContent = entry.title;
  const duration = Number.isFinite(entry.minutes)
    ? (entry.kind === "series" ? `${entry.minutes} min premiere` : `${entry.minutes} min`)
    : "Runtime via TMDB";
  byId("pick-meta").textContent = `${entry.year}  /  ${duration}  /  ${entry.kind === "series" ? "TV series" : "Movie"}`;
  const qualities = traits.map((trait) => trait.charAt(0).toUpperCase() + trait.slice(1)).join(", ");
  const reason = entry.reason || entry.overview || "A title surfaced from the TMDB catalogue.";
  byId("pick-reason").textContent = qualities ? `${reason} Matched qualities include ${qualities.toLowerCase()}.` : reason;
  byId("calmer").hidden = byId("another").hidden = !lastRequest;
  feature.querySelector(".eyebrow").textContent = lastRequest ? "Tonight’s pick" : "From the catalog";
  feature.querySelector("dt").textContent = lastRequest ? "Why this film?" : "Cooper’s note";
  const tradeoff = byId("pick-tradeoff");
  tradeoff.textContent = entry.tradeoff || entry.context || "";
  tradeoff.previousElementSibling.textContent = entry.tradeoff ? "The trade-off" : "Viewing context";
  tradeoff.parentElement.hidden = !tradeoff.textContent;
  byId("source").href = entry.source || `https://www.themoviedb.org/${entry.kind === "series" ? "tv" : "movie"}`;
  const signalList = byId("pick-signals");
  const signalSource = catalogEntry.traits ?? {};
  const signals = Object.entries(signalSource).sort(([, a], [, b]) => b - a).slice(0, 5);
  signalList.replaceChildren(...signals.map(([signal]) => {
    const item = document.createElement("li");
    item.textContent = signal;
    return item;
  }));
  const related = catalogNeighbors(entry);
  const relatedList = byId("related-items");
  relatedList.replaceChildren(...related.map(({ candidate }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "related-item";
    const title = document.createElement("span");
    title.textContent = candidate.title;
    const meta = document.createElement("small");
    meta.textContent = `${candidate.year} · ${candidate.kind === "series" ? "Series" : "Film"}`;
    button.append(title, meta);
    button.addEventListener("click", () => {
      openCatalogEntry(candidate);
    });
    return button;
  }));
  renderConstellation(entry, related);
  byId("constellation").hidden = true;
  byId("open-constellation").hidden = !related.length;
  feature.hidden = false;
  renderWatchlist();
}

function renderCatalog() {
  const filters = byId("browse-advanced");
  if (!filters.children.length) {
    const choices = {
      genre: [...new Set(catalog.flatMap(x => x.genres || []))].sort(),
      decade: [...new Set(catalog.map(x => Math.floor(x.year / 10) * 10))].sort((a,b) => b-a),
      year: [...new Set(catalog.map(x => x.year))].sort((a,b) => b-a),
      director: [...new Set(catalog.map(x => x.director).filter(Boolean))].sort(),
      runtime: ["Under 90 min","90–120 min","Over 120 min"],
      country: [...new Set(catalog.flatMap(x => x.countries || []))].sort(),
      language: [...new Set(catalog.map(x => x.language).filter(Boolean))].sort()
    };
    for (const [key, values] of Object.entries(choices)) {
      if (!values.length) continue;
      const label = el("label", key[0].toUpperCase() + key.slice(1));
      const select = el("select");
      select.append(new Option("Any", ""));
      values.forEach(value => select.append(new Option(String(value), String(value))));
      select.dataset.filter = key;
      select.onchange = () => { browseFilters[key] = select.value; browseLimit = 24; renderCatalog(); };
      label.append(select); filters.append(label);
    }
  }
  filters.querySelectorAll("select").forEach(select => { select.value = browseFilters[select.dataset.filter] || ""; });
  const entries = catalog.filter(entry => {
    if (browseFormat && entry.kind !== browseFormat) return false;
    const f = browseFilters;
    if (f.genre && !entry.genres?.includes(f.genre)) return false;
    if (f.decade && Math.floor(entry.year / 10) * 10 !== Number(f.decade)) return false;
    if (f.year && entry.year !== Number(f.year)) return false;
    if (f.director && entry.director !== f.director) return false;
    if (f.country && !entry.countries?.includes(f.country)) return false;
    if (f.language && entry.language !== f.language) return false;
    if (f.runtime && (!entry.minutes || (f.runtime === "Under 90 min" && entry.minutes >= 90) ||
      (f.runtime === "90–120 min" && (entry.minutes < 90 || entry.minutes > 120)) ||
      (f.runtime === "Over 120 min" && entry.minutes <= 120))) return false;
    if (f.trait && !entry.traits?.[f.trait]) return false;
    return true;
  });
  const sort = byId("browse-sort").value;
  if (sort === "title") entries.sort((a,b) => a.title.localeCompare(b.title));
  if (sort === "newest") entries.sort((a,b) => b.year-a.year);
  if (sort === "oldest") entries.sort((a,b) => a.year-b.year);
  const active = byId("active-filters");
  active.replaceChildren();
  Object.entries(browseFilters).filter(([,v]) => v).forEach(([key,value]) => {
    const remove = el("button", value + " ×", "topic-link");
    remove.onclick = () => { delete browseFilters[key]; browseLimit=24; renderCatalog(); };
    active.append(remove);
  });
  byId("catalog-items").replaceChildren(...entries.slice(0,browseLimit).map(entry => {
    const li = el("li"); li.append(createPosterCard(entry)); return li;
  }));
  byId("browse-count").textContent = entries.length + (entries.length === 1 ? " title" : " titles");
  byId("browse-more").hidden = entries.length <= browseLimit;
}
function collectionPreview(collection) {
  const variants = ["triptych", "strip", "text", "standard"];
  const variant = variants[collections.indexOf(collection) % variants.length] || "standard";
  const card = el("article", "", "collection-card collection-card--" + variant);
  const art = el("div", "", "collection-composition");
  collection.covers.map(id => bySlug.get(id)).filter(Boolean).forEach(entry => art.append(createArtwork(entry, "collection-poster")));
  const link = routeLink("", "#collection/" + collection.slug, "collection-preview-link");
  const copy = el("div", "", "collection-preview-copy");
  copy.append(el("p", collection.category + " · " + collection.films.length + " titles", "eyebrow"),
    el("h2", collection.title), el("p", collection.description, "collection-description"));
  link.append(art, copy);
  card.append(link); return card;
}
function renderCollections() {
  const filters = byId("collection-filters");
  filters.replaceChildren();
  ["", ...new Set(collections.map(c => c.category))].forEach(category => {
    const button = el("button", category || "All collections", "topic-link");
    button.setAttribute("aria-pressed", String(category === collectionCategory));
    button.onclick = () => { collectionCategory = category; renderCollections(); };
    filters.append(button);
  });
  byId("collection-grid").replaceChildren(...collections.filter(c => !collectionCategory || c.category === collectionCategory).map(collectionPreview));
}
function renderCollectionPage(slug) {
  const page = byId("collection-detail");
  const collection = collectionBySlug.get(slug);
  page.replaceChildren(routeLink("← All collections", "#collections", "back-link"));
  if (!collection) { page.append(el("p", "Collection not found.")); return; }
  const intro = el("div", "", "collection-intro");
  const copy = el("div");
  copy.append(el("p", collection.category + " · " + collection.attribution, "eyebrow"),
    el("h1", collection.title), el("p", collection.description), el("p", collection.films.length + " titles", "eyebrow"));
  const art = el("div", "", "collection-composition");
  collection.covers.map(id => bySlug.get(id)).filter(Boolean).forEach(entry => art.append(createArtwork(entry, "collection-poster")));
  intro.append(copy, art);
  const grid = el("div", "", "detail-related-grid collection-film-grid");
  collectionEntries(collection).forEach(entry => grid.append(createPosterCard(entry)));
  page.append(intro, grid);
  const related = collections.filter(c => c !== collection && c.films.some(id => collection.films.includes(id))).slice(0,3);
  if (related.length) {
    page.append(el("h2", "Related collections", "section-title"));
    const row = el("div", "", "collection-grid");
    row.append(...related.map(collectionPreview)); page.append(row);
  }
}
function renderExplore() {
  const grid = byId("explore-grid");
  const groups = [...topics, ["city","City stories"], ["connection","Human connection"], ["suspense","Tension and suspense"]].filter(([trait]) => !exploreTrait || exploreTrait === trait);
  const sections = [];
  for (const [trait, title] of groups) {
    const entries = catalog.filter(entry => entry.traits?.[trait]);
    if (!entries.length) continue;
    const section = el("section", "", "explore-group");
    const header = el("div", "", "shelf-heading");
    header.append(el("h2", title), routeLink("View titles →", "#browse/trait/" + trait));
    const rail = el("div", "", "poster-rail");
    rail.append(...entries.slice(0,8).map(entry => createPosterCard(entry)));
    section.append(header, rail); sections.push(section);
  }
  if (!exploreTrait) {
    for (const [label, values, key] of [
      ["Genres", [...new Set(catalog.flatMap(x => x.genres || []))].sort(), "genre"],
      ["Filmmakers", [...new Set(catalog.map(x => x.director).filter(Boolean))].sort(), "director"],
      ["Across the decades", [...new Set(catalog.map(x => Math.floor(x.year / 10) * 10))].sort((a,b) => b-a), "decade"]
    ]) {
      const section = el("section", "", "explore-group");
      const links = el("div", "", "topic-links");
      values.forEach(value => links.append(topicLink(String(value) + (key === "decade" ? "s" : ""), "#browse/" + key + "/" + encodeURIComponent(value))));
      section.append(el("h2", label), links); sections.push(section);
    }
    const section = el("section", "", "explore-group");
    const row = el("div", "", "collection-grid");
    row.append(...collections.filter(c => c.featured).slice(0,3).map(collectionPreview));
    section.append(el("h2", "Related collections"), row); sections.push(section);
  }
  document.querySelectorAll("[data-explore]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.explore === exploreTrait)));
  grid.replaceChildren(...sections);
  byId("explore-count").textContent = sections.length + " themes";
}
function renderHomeShelves() {
  const select = titles => titles.map(title => catalog.find(x => x.title === title)).filter(Boolean);
  const first = select(["Interstellar","In the Mood for Love","The Godfather","Spirited Away","Arrival","The Grand Budapest Hotel","Parasite","Blade Runner"]);
  const second = select(["Perfect Days","The Conversation","Pather Panchali","Aftersun","The Red Shoes","Severance","The Lunchbox","Stalker"]);
  byId("home-catalog").replaceChildren(...first.map(x => createPosterCard(x)));
  byId("home-quiet").replaceChildren(...second.map(x => createPosterCard(x)));
  byId("home-collections").replaceChildren(...collections.filter(c => c.featured).slice(0,3).map(collectionPreview));
  const moods = [["Quiet","quiet"],["Lonely","lonely"],["Suspenseful","suspense"],["Comforting","comfort"]];
  byId("home-moods").replaceChildren(...moods.map(([label,trait]) => topicLink(label, "#explore/" + trait)));
  const genres = ["Science Fiction","Drama","Comedy","Horror","Crime","Animation"];
  byId("home-genres").replaceChildren(...genres.map(name => topicLink(name, "#browse/genre/" + encodeURIComponent(name))));
}

async function recommend(request, initial = false) {
  if (busy) return;
  busy = true;
  const processing = [form.querySelector("button"), byId("calmer"), byId("another")];
  for (const button of processing) button.disabled = true;
  if (!initial) {
    feature.hidden = true;
    byId("constellation").hidden = true;
    feature.classList.add("is-loading");
    feature.hidden = false;
  }
  showStatus(initial ? "" : "Finding a pick…");
  try {
    const response = await fetch("/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Cooper couldn’t reach the recommendation service. Please try again in a moment.");
    }
    if (!response.ok) throw new Error(result.error ?? "Cooper couldn’t read that request.");
    if (!result.pick) {
      feature.hidden = true;
      showStatus("No matching pick. Try a different mood or runtime.");
      return;
    }
    lastRequest = request;
    renderPick(result.pick, result.matches);
    showStatus(initial ? "" : `Cooper picked ${result.pick.title}.`, "success");
  } catch (error) {
    feature.hidden = true;
    showStatus(error instanceof Error ? error.message : "Cooper couldn’t load a pick.", "error");
  } finally {
    feature.classList.remove("is-loading");
    busy = false;
    for (const button of processing) button.disabled = false;
  }
}

function readBrief() {
  return {
    brief: byId("brief").value.trim(),
    kind: byId("kind").value,
    limit: byId("limit").value ? Number(byId("limit").value) : null,
    excluded: [],
  };
}

document.querySelectorAll("[data-query]").forEach((button) => {
  button.addEventListener("click", () => {
    byId("brief").value = button.dataset.query;
    byId("brief").focus();
  });
});

function navigate() {
  const hash = location.hash || "#discover";
  const parts = hash.slice(1).split("/");
  const section = parts[0] === "film" ? "film-detail" : parts[0] === "collection" ? "collection-detail" :
    parts[0] === "search" ? "search-page" : ["browse","watchlist","collections","explore"].includes(parts[0]) ? parts[0] : "discover";
  document.querySelector("main").dataset.view = section;
  for (const id of ["discover","browse","explore","collections","watchlist","film-detail","collection-detail","search-page"]) {
    byId(id).hidden = id !== section;
    const link = byId(id + "-link");
    if (link) { if (id === section) link.setAttribute("aria-current","page"); else link.removeAttribute("aria-current"); }
  }
  if (section === "film-detail") {
    let origin;
    try { origin = JSON.parse(sessionStorage.getItem("cooper.return") || "null"); } catch {}
    const back = byId("detail-back");
    back.href = origin?.hash || "#browse";
    back.textContent = origin?.hash?.startsWith("#collection/") ? "← Back to collection" : "← Back";
    renderFilmDetail(parts);
  } else {
    detailSequence++;
    byId("discover").append(byId("constellation"));
    if (section === "browse") {
      browseFilters = {}; browseFormat = "";
      if (parts[1] === "genre" && parts[2]) browseFilters = { genre: decodeURIComponent(parts[2]) };
      if (parts[1] === "trait" && parts[2]) browseFilters = { trait: parts[2] };
      if (["director","decade"].includes(parts[1]) && parts[2]) browseFilters = { [parts[1]]: decodeURIComponent(parts[2]) };
      if (pendingBrowse) {
        browseFilters = pendingBrowse.filters || {}; browseFormat = pendingBrowse.format || "";
        browseLimit = pendingBrowse.limit || 24; byId("browse-sort").value = pendingBrowse.sort || "default";
        pendingBrowse = null;
      } else browseLimit = 24;
      document.querySelectorAll("[data-format]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.format === browseFormat)));
      renderCatalog();
    }
    if (section === "explore") { exploreTrait = parts[1] || ""; renderExplore(); }
    if (section === "collections") renderCollections();
    if (section === "collection-detail") renderCollectionPage(parts[1] || "");
    if (section === "search-page") renderSearchPage(decodeURIComponent(parts.slice(1).join("/")));
  }
  window.scrollTo({ top: pendingScroll || 0, behavior: "instant" });
  pendingScroll = null;
  updateNavIndicator();
}
function updateNavIndicator() {
  const nav = document.querySelector(".rail");
  const indicator = nav.querySelector(".nav-indicator");
  const active = nav.querySelector('[aria-current="page"]');
  if (!active) { indicator.classList.remove("is-active"); return; }
  const parent = nav.getBoundingClientRect();
  const item = active.getBoundingClientRect();
  indicator.style.setProperty("--indicator-x", (item.left - parent.left) + "px");
  indicator.style.setProperty("--indicator-width", item.width + "px");
  indicator.classList.add("is-active");
}
window.addEventListener("resize", updateNavIndicator, { passive: true });
byId("detail-back").addEventListener("click", () => {
  try {
    const origin = JSON.parse(sessionStorage.getItem("cooper.return") || "null");
    if (origin?.hash) { pendingScroll = origin.scroll; if (origin.hash.startsWith("#browse")) pendingBrowse = origin; }
  } catch {}
});
byId("browse-more").onclick = () => { browseLimit += 24; renderCatalog(); };

byId("browse-sort").addEventListener("change", renderCatalog);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  recommend(readBrief());
});
byId("save").addEventListener("click", () => { if (pick) toggleSaved(pick); });
byId("calmer").addEventListener("click", () => {
  if (pick && lastRequest) recommend({ ...lastRequest, calmer: true, excluded: [...new Set([...lastRequest.excluded, pick.title])] });
});
byId("another").addEventListener("click", () => {
  if (pick && lastRequest) recommend({ ...lastRequest, excluded: [...new Set([...lastRequest.excluded, pick.title])] });
});
byId("open-constellation").addEventListener("click", () => {
  if (!pick) return;
  byId("constellation").hidden = false;
  byId("constellation").scrollIntoView({ behavior: "smooth", block: "start" });
});
const formats = document.querySelectorAll("[data-format]");
for (const button of formats) {
  button.addEventListener("click", () => {
    browseFormat = button.dataset.format;
    browseLimit = 24;
    for (const option of formats) option.setAttribute("aria-pressed", String(option === button));
    renderCatalog();
  });
}
const exploreButtons = document.querySelectorAll("[data-explore]");
for (const button of exploreButtons) {
  button.addEventListener("click", () => {
    exploreTrait = button.dataset.explore;
    for (const option of exploreButtons) option.setAttribute("aria-pressed", String(option === button));
    renderExplore();
  });
}

const searchDialog = byId("search-dialog");
const globalSearchInput = byId("global-search-input");
const globalSearchResults = byId("global-search-results");

async function searchTmdb(query) {
  const key = query.trim().toLowerCase();
  if (tmdbSearchCache.has(key)) return tmdbSearchCache.get(key);
  const params = new URLSearchParams({ query: key });
  const result = await limitedFetch("/api/tmdb/search?" + params)
    .catch(() => ({ results: [], error: true }));
  if (!result.error && result.configured !== false) tmdbSearchCache.set(key, result);
  return result;
}

function openSearchEntry(entry) {
  rememberSearch(globalSearchInput.value);
  searchDialog.close();
  openCatalogEntry(entry);
}

function appendSearchLabel(text) {
  const label = document.createElement("p");
  label.className = "search-group-label";
  label.textContent = text;
  globalSearchResults.append(label);
}

function appendSearchResult(entry, remote = false) {
  const result = document.createElement("button");
  result.type = "button";
  result.className = "search-result";
  if (remote && entry.poster) {
    const image = document.createElement("img");
    image.className = "search-result-art";
    image.src = entry.poster;
    image.alt = "";
    image.loading = "lazy";
    result.append(image);
  }
  const copy = document.createElement("span");
  copy.className = "search-result-copy";
  const title = document.createElement("strong");
  title.textContent = entry.title;
  const details = document.createElement("small");
  const rating = remote && Number.isFinite(entry.rating) && entry.rating > 0 ? ` · TMDB ${entry.rating.toFixed(1)}` : "";
  details.textContent = `${entry.year || "Year unknown"} · ${entry.kind === "series" ? "TV series" : "Movie"}${rating}`;
  copy.append(title, details);
  result.append(copy);
  result.addEventListener("click", () => {
    if (!remote) return openSearchEntry(entry);
    openSearchEntry({
      title: entry.title,
      year: entry.year ?? null,
      id: entry.id,
      media_type: entry.media_type,
      kind: entry.kind,
      minutes: null,
      overview: entry.overview,
      reason: entry.overview || "A title found in the TMDB catalogue.",
      tradeoff: "This title is outside Cooper’s editorial pilot catalog for now.",
      source: `https://www.themoviedb.org/${entry.media_type}/${entry.id}`,
      traits: {},
    });
  });
  globalSearchResults.append(result);
}

const recentSearchKey = "cooper.search.recent.v1";
function recentSearches() {
  try {
    const values = JSON.parse(localStorage.getItem(recentSearchKey) || "[]");
    return Array.isArray(values) ? values.filter((value) => typeof value === "string").slice(0, 5) : [];
  } catch { return []; }
}
function rememberSearch(value) {
  const query = value.trim().slice(0, 100);
  if (!query) return;
  const values = [query, ...recentSearches().filter((item) => item.toLowerCase() !== query.toLowerCase())].slice(0, 5);
  try { localStorage.setItem(recentSearchKey, JSON.stringify(values)); } catch { /* Search remains available without storage. */ }
}

function matchingCollections(query) {
  const q = query.trim().toLowerCase();
  return q ? collections.filter(c => (c.title + " " + c.description + " " + c.category).toLowerCase().includes(q)) : [];
}
function openSearchPage(query) {
  const q = query.trim().slice(0, 100);
  if (!q) return;
  rememberSearch(q);
  if (searchDialog.open) searchDialog.close();
  location.hash = "#search/" + encodeURIComponent(q);
}
let pageSearchSequence = 0;
async function renderSearchPage(query) {
  const sequence = ++pageSearchSequence;
  const q = query.trim().toLowerCase();
  byId("search-page-title").textContent = "Results for “" + query + "”";
  const target = byId("search-page-results");
  target.replaceChildren();
  if (!q) { target.append(el("p", "Enter a search to find titles.")); return; }
  const titles = catalog.filter(x => x.title.toLowerCase().includes(q));
  const editorial = catalog.filter(x => !titles.includes(x) &&
    (x.reason + " " + Object.keys(x.traits || {}).join(" ")).toLowerCase().includes(q));
  function addGrid(label, entries) {
    if (!entries.length) return;
    const section = el("section", "", "search-section");
    const grid = el("div", "", "detail-related-grid collection-film-grid");
    entries.forEach(x => grid.append(createPosterCard(x)));
    section.append(el("h2", label), grid); target.append(section);
  }
  addGrid("Matching titles", titles);
  addGrid("COOPER editorial matches", editorial);
  const matches = matchingCollections(q);
  if (matches.length) {
    const section = el("section", "", "search-section");
    const grid = el("div", "", "collection-grid");
    grid.append(...matches.map(collectionPreview));
    section.append(el("h2", "Collections"), grid); target.append(section);
  }
  const themes = topics.filter(([key,label]) => (key + " " + label).toLowerCase().includes(q));
  if (themes.length) {
    const section = el("section", "", "search-section");
    const links = el("div", "", "topic-links");
    themes.forEach(([key,label]) => links.append(topicLink(label, "#explore/" + key)));
    section.append(el("h2", "Themes"), links); target.append(section);
  }
  if (q.length < 2) return;
  const status = el("p", "Searching TMDB…", "search-empty"); target.append(status);
  const remote = await searchTmdb(q);
  if (sequence !== pageSearchSequence || !location.hash.startsWith("#search/")) return;
  status.remove();
  if (remote.error || remote.configured === false) {
    const retry = el("button", "Retry TMDB search", "topic-link");
    retry.onclick = () => renderSearchPage(query);
    target.append(el("p", "TMDB search is unavailable."), retry);
  } else {
    const seen = new Set([...titles, ...editorial].map(x => x.media_type + ":" + x.id));
    addGrid("From TMDB", (remote.results || []).filter(x => !seen.has(x.media_type + ":" + x.id)));
  }
  if (!target.children.length) target.append(el("p", "No matching titles or collections."));
}

async function renderSearchResults(query = "") {
  const sequence = ++searchSequence;
  const normalized = query.trim().toLowerCase();
  const localResults = catalog.filter((entry) => {
    if (!normalized) return true;
    return `${entry.title} ${entry.reason} ${Object.keys(entry.traits).join(" ")}`.toLowerCase().includes(normalized);
  }).slice(0, 8);
  globalSearchResults.replaceChildren();
  if (!normalized) {
    const recent = recentSearches();
    if (recent.length) {
      appendSearchLabel("Recent searches");
      recent.forEach((term) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "search-result search-recent";
        button.textContent = term;
        button.addEventListener("click", () => {
          globalSearchInput.value = term;
          renderSearchResults(term);
          globalSearchInput.focus();
        });
        globalSearchResults.append(button);
      });
    }
  }
  if (localResults.length) {
    appendSearchLabel("Cooper catalog");
    localResults.forEach((entry) => appendSearchResult(entry));
  }
  if (normalized) {
    const matches = matchingCollections(normalized);
    if (matches.length) {
      appendSearchLabel("Collections");
      matches.slice(0, 4).forEach(c => globalSearchResults.append(routeLink(c.title, "#collection/" + c.slug, "search-result")));
      globalSearchResults.querySelectorAll("a.search-result").forEach(a => a.onclick = () => { rememberSearch(normalized); searchDialog.close(); });
    }
    const viewAll = el("button", "View all results →", "search-retry");
    viewAll.onclick = () => openSearchPage(query);
    globalSearchResults.append(viewAll);
  }
  if (normalized.length < 2) {
    if (!localResults.length) {
      const empty = document.createElement("p");
      empty.textContent = "Type at least two characters to search TMDB.";
      empty.className = "search-empty";
      globalSearchResults.append(empty);
    }
    return;
  }
  const pending = document.createElement("p");
  pending.textContent = "Searching TMDB…";
  pending.className = "search-empty";
  globalSearchResults.append(pending);
  const remote = await searchTmdb(normalized);
  if (sequence !== searchSequence) return;
  const seen = new Set(localResults.map((entry) => `${entry.title.toLowerCase()}::${entry.year}`));
  const remoteResults = (remote.results || []).filter((entry) => !seen.has(`${entry.title.toLowerCase()}::${entry.year}`));
  pending.remove();
  if (remoteResults.length) {
    appendSearchLabel("From TMDB");
    remoteResults.forEach((entry) => appendSearchResult(entry, true));
  }
  if (remote.error) {
    const retry = document.createElement("button");
    retry.className = "search-retry";
    retry.textContent = "Retry TMDB search";
    retry.onclick = () => renderSearchResults(normalized);
    globalSearchResults.append(retry);
  }
  if ((remote.error || remote.configured === false) && localResults.length) {
    const note = document.createElement("p");
    note.className = "search-empty";
    note.textContent = remote.error
      ? "TMDB is temporarily unavailable; showing matching Cooper titles."
      : "TMDB search is not connected; showing Cooper titles.";
    globalSearchResults.append(note);
  }
  if (!localResults.length && !remoteResults.length) {
    const empty = document.createElement("p");
    empty.textContent = remote.error
      ? "TMDB search is temporarily unavailable. Try again shortly."
      : remote.configured === false
        ? "TMDB search is not connected. Check the app’s TMDB setup."
        : "No Cooper or TMDB title matches that search.";
    empty.className = "search-empty";
    globalSearchResults.append(empty);
  }
}

globalSearchInput.addEventListener("keydown", (event) => {
  const results = [...globalSearchResults.querySelectorAll("button.search-result")];
  if (!results.length || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
  event.preventDefault();
  const active = results.findIndex((item) => item.getAttribute("aria-selected") === "true");
  const next = event.key === "ArrowDown"
    ? (active + 1) % results.length
    : (active <= 0 ? results.length - 1 : active - 1);
  results.forEach((item, index) => item.setAttribute("aria-selected", String(index === next)));
  results[next].scrollIntoView({ block: "nearest" });
});

byId("open-search").addEventListener("click", () => {
  searchDialog.showModal();
  globalSearchInput.value = "";
  renderSearchResults();
  globalSearchInput.focus();
});
byId("close-search").addEventListener("click", () => searchDialog.close());
let searchTimer;
globalSearchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => renderSearchResults(globalSearchInput.value), 220);
});
byId("global-search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const selected = globalSearchResults.querySelector('button[aria-selected="true"]');
  if (selected) selected.click(); else openSearchPage(globalSearchInput.value);
});
window.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    byId("open-search").click();
  }
  if (event.key === "Escape" && searchDialog.open) searchDialog.close();
});
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const historyViews = new Map();
function historyKey() {
  let key = history.state?.cooperKey;
  if (!key) {
    key = Date.now().toString(36) + Math.random().toString(36).slice(2);
    history.replaceState({ ...history.state, cooperKey: key }, "");
  }
  return key;
}
history.scrollRestoration = "manual";
let activeHistoryKey = historyKey();
let lastScroll = window.scrollY;
window.addEventListener("scroll", () => { lastScroll = window.scrollY; }, { passive: true });
let heroVisible = true;
function updateEnvironmentalMotion() {
  document.documentElement.toggleAttribute("data-motion-paused", document.hidden || !heroVisible || reducedMotion.matches);
}
document.addEventListener("visibilitychange", updateEnvironmentalMotion);
reducedMotion.addEventListener("change", updateEnvironmentalMotion);
if ("IntersectionObserver" in window) {
  const heroObserver = new IntersectionObserver(([record]) => {
    heroVisible = record.isIntersecting;
    updateEnvironmentalMotion();
  });
  heroObserver.observe(document.querySelector(".orbit-stage"));
}
updateEnvironmentalMotion();
window.addEventListener("hashchange", () => {
  historyViews.set(activeHistoryKey, { scroll: lastScroll, filters: { ...browseFilters }, format: browseFormat, limit: browseLimit, sort: byId("browse-sort").value });
  activeHistoryKey = historyKey();
  const previous = historyViews.get(activeHistoryKey);
  if (previous && pendingScroll === null) {
    pendingScroll = previous.scroll;
    if (location.hash.startsWith("#browse")) pendingBrowse = previous;
  }
  if (document.startViewTransition && !reducedMotion.matches && !document.hidden) {
    document.startViewTransition(() => navigate());
  } else navigate();
});
if ("IntersectionObserver" in window && !reducedMotion.matches) {
  const reveals = new IntersectionObserver(records => {
    records.forEach(record => {
      if (!record.isIntersecting) return;
      reveals.unobserve(record.target);
      record.target.classList.add("has-entered");
    });
  }, { threshold: .08 });
  document.querySelectorAll("#discover .home-shelf:nth-of-type(n+3)").forEach(section => reveals.observe(section));
}
renderWatchlist();
renderHomeShelves();
navigate();
