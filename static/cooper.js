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
const collections = [
  { title: "City after dark", description: "Night streets and changing directions.", traits: ["city", "night"] },
  { title: "The art of the ordinary", description: "Routines and small gestures that shape a life.", traits: ["routine", "quiet"] },
  { title: "Friendship, slowly", description: "Companionship built through patience and repetition.", traits: ["connection", "quiet"] },
  { title: "Journeys with no hurry", description: "A road, an errand or a traveler moving slowly.", traits: ["journey", "place"] },
];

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

async function getTmdbData(entry) {
  const key = artworkKey(entry);
  let artwork = tmdbCache.get(key);
  if (!artwork) {
    let request = tmdbPending.get(key);
    if (!request) {
      const params = new URLSearchParams({ title: entry.title, year: String(entry.year), kind: entry.kind });
      request = fetch(`/api/tmdb/lookup?${params}`)
        .then((response) => response.ok ? response.json() : { found: false })
        .catch(() => ({ found: false }));
      tmdbPending.set(key, request);
    }
    artwork = await request;
    tmdbCache.set(key, artwork);
    tmdbPending.delete(key);
  }
  return artwork;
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
  image.src = source;
  image.alt = `${entry.title} ${options.backdrop ? "backdrop" : "poster"}`;
  image.loading = options.backdrop ? "eager" : "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => {
    frame.dataset.state = "fallback";
    frame.replaceChildren(document.createTextNode(entry.title));
  }, { once: true });
  frame.replaceChildren(image);
  frame.dataset.state = "ready";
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
    request = fetch(`/api/tmdb/details?${params}`)
      .then((response) => response.ok ? response.json() : { found: false })
      .catch(() => ({ found: false }));
    tmdbDetailsPending.set(key, request);
  }
  const details = await request;
  tmdbDetailsCache.set(key, details);
  tmdbDetailsPending.delete(key);
  return details;
}

function renderTmdbDetails(artwork, details) {
  const node = byId("tmdb-details");
  if (!details?.found) {
    node.replaceChildren();
    return;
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
    saved = stored.filter((entry) => entry && typeof entry.title === "string" && Number.isInteger(entry.year));
  }
} catch {
  saved = [];
}

function isSaved(entry) {
  return saved.some((item) => item.title === entry.title && item.year === entry.year);
}

function renderWatchlist() {
  byId("saved-count").textContent = saved.length;
  byId("watchlist-count").textContent = `${saved.length} ${saved.length === 1 ? "title" : "titles"}`;
  byId("empty-watchlist").hidden = saved.length > 0;
  const rows = saved.map((item) => {
    const row = document.createElement("li");
    const catalogEntry = catalog.find((entry) => entry.title === item.title && entry.year === item.year);
    const art = catalogEntry ? createArtwork(catalogEntry, "saved-art") : null;
    const copy = document.createElement("div");
    copy.className = "saved-copy";
    const label = document.createElement("span");
    label.className = "saved-title";
    label.textContent = item.title;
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
    saved = saved.filter((item) => item.title !== entry.title || item.year !== entry.year);
  } else {
    saved.push({ title: entry.title, year: entry.year });
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    showStatus("Watchlist changes will last until you close this page.", "error");
  }
  renderWatchlist();
}

function catalogNeighbors(entry) {
  const catalogEntry = catalog.find((candidate) => candidate.title === entry.title && candidate.year === entry.year) ?? entry;
  const signalSource = catalogEntry.traits ?? {};
  return catalog.filter((candidate) => candidate.title !== entry.title || candidate.year !== entry.year).map((candidate) => {
    const shared = Object.keys(signalSource).reduce((score, trait) => score + ((signalSource[trait] && candidate.traits?.[trait]) ? Math.min(signalSource[trait], candidate.traits[trait]) : 0), 0);
    return { candidate, shared };
  }).sort((a, b) => b.shared - a.shared).filter(({ shared }) => shared > 0).slice(0, 3);
}

function openCatalogEntry(entry) {
  lastRequest = null;
  renderPick(entry);
  location.hash = "#discover";
  navigate();
  const heading = byId("pick-title");
  heading.tabIndex = -1;
  heading.focus();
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
  meta.textContent = `${entry.year} · ${entry.kind === "series" ? "TV series" : "Film"}${entry.minutes ? ` · ${entry.minutes} min` : ""}`;
  open.append(title, meta);
  open.addEventListener("click", () => openCatalogEntry(entry));
  card.append(open);
  if (options.save !== false) {
    const save = document.createElement("button");
    save.type = "button";
    save.className = "poster-save";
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

function renderHomeShelves() {
  const first = catalog.slice(0, 8);
  const quiet = catalog.filter((entry) => entry.traits?.quiet).slice(0, 8);
  byId("home-catalog").replaceChildren(...first.map((entry) => createPosterCard(entry)));
  byId("home-quiet").replaceChildren(...quiet.map((entry) => createPosterCard(entry)));
  byId("home-selection-title").textContent = first.length ? "From the Cooper collection" : "Films to explore";
  byId("home-quiet-title").textContent = quiet.length ? "Small moments, lasting feeling" : "Take a closer look";
  byId("home-quiet-title").closest(".home-shelf").hidden = !quiet.length;
}

function renderConstellation(entry, related = catalogNeighbors(entry)) {
  const svg = byId("constellation-map-svg");
  const list = byId("constellation-list");
  const namespace = "http://www.w3.org/2000/svg";
  svg.replaceChildren();
  list.replaceChildren();
  const center = { x: 400, y: 210 };
  const positions = [{ x: 150, y: 95 }, { x: 650, y: 100 }, { x: 650, y: 320 }];
  const label = (value, limit = 18) => value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
  for (const [index, { candidate }] of related.entries()) {
    const position = positions[index];
    const line = document.createElementNS(namespace, "line");
    line.setAttribute("x1", center.x);
    line.setAttribute("y1", center.y);
    line.setAttribute("x2", position.x);
    line.setAttribute("y2", position.y);
    line.setAttribute("class", "constellation-line");
    svg.append(line);
    const node = document.createElementNS(namespace, "circle");
    node.setAttribute("cx", position.x);
    node.setAttribute("cy", position.y);
    node.setAttribute("r", "25");
    node.setAttribute("class", "constellation-node");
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
    meta.textContent = `${candidate.year} · ${candidate.kind === "series" ? "Series" : "Film"} · shared catalog signals`;
    button.addEventListener("click", () => {
      lastRequest = null;
      renderPick(candidate);
      byId("pick-title").tabIndex = -1;
      byId("pick-title").focus();
    });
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
  pick = entry;
  hydrateArtwork(entry, byId("pick-art"), { backdrop: true });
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
  feature.querySelector("dt").textContent = lastRequest ? "Why it fits" : "What to expect";
  byId("pick-tradeoff").textContent = entry.tradeoff || "Cooper has not editorially scored this TMDB title yet.";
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
      lastRequest = null;
      renderPick(candidate);
      byId("pick-title").tabIndex = -1;
      byId("pick-title").focus();
    });
    return button;
  }));
  renderConstellation(entry, related);
  byId("constellation").hidden = true;
  feature.hidden = false;
  renderWatchlist();
}

function renderCatalog() {
  const tiles = catalog.filter(entry => !browseFormat || entry.kind === browseFormat).map(entry => {
    const tile = document.createElement("li");
    tile.append(createPosterCard(entry));
    return tile;
  });
  byId("catalog-items").replaceChildren(...tiles);
  byId("browse-count").textContent = `${tiles.length} ${tiles.length === 1 ? "title" : "titles"}`;
}

function renderCollections() {
  const grid = byId("collection-grid");
  grid.replaceChildren();
  collections.forEach((collection, index) => {
    const entries = catalog.filter((entry) => collection.traits.every((trait) => entry.traits?.[trait])).slice(0, 4);
    if (!entries.length) return;
    const card = document.createElement("article");
    card.className = "collection-card";
    const indexLabel = document.createElement("span");
    indexLabel.className = "collection-index";
    indexLabel.textContent = `${String(index + 1).padStart(2, "0")} / ${entries.length} titles`;
    const heading = document.createElement("h2");
    heading.textContent = collection.title;
    const description = document.createElement("p");
    description.textContent = collection.description;
    const list = document.createElement("ul");
    list.className = "collection-list";
    entries.forEach((entry) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      const title = document.createElement("span");
      title.textContent = entry.title;
      const meta = document.createElement("small");
      meta.textContent = `${entry.year} · ${entry.kind === "series" ? "Series" : "Film"}`;
      button.append(title, meta);
      button.addEventListener("click", () => openCatalogEntry(entry));
      item.append(button);
      list.append(item);
    });
    card.append(createArtwork(entries[0], "collection-art"), indexLabel, heading, description, list);
    grid.append(card);
  });
}

function renderExplore() {
  const grid = byId("explore-grid");
  const entries = catalog.filter((entry) => !exploreTrait || entry.traits?.[exploreTrait]);
  grid.replaceChildren(...entries.map((entry) => createPosterCard(entry, { className: "explore-card", reason: true })));
  byId("explore-count").textContent = `${entries.length} ${entries.length === 1 ? "title" : "titles"}`;
}

async function recommend(request, initial = false) {
  if (busy) return;
  busy = true;
  const processing = [form.querySelector("button"), byId("calmer"), byId("another")];
  for (const button of processing) button.disabled = true;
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
      showStatus(feature.hidden
        ? "No match in the pilot catalog. Try a different mood or runtime."
        : "No matching pick for that request. The previous pick is below.");
      return;
    }
    lastRequest = request;
    renderPick(result.pick, result.matches);
    showStatus(initial ? "" : `Cooper picked ${result.pick.title}.`, "success");
  } catch (error) {
    showStatus(error instanceof Error ? error.message : "Cooper couldn’t load a pick.", "error");
  } finally {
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
  const section = ["#browse", "#watchlist", "#collections", "#explore"].includes(location.hash) ? location.hash.slice(1) : "discover";
  document.querySelector("main").dataset.view = section;
  for (const id of ["discover", "browse", "explore", "collections", "watchlist"]) {
    byId(id).hidden = id !== section;
    if (id === section) byId(id + "-link").setAttribute("aria-current", "page");
    else byId(id + "-link").removeAttribute("aria-current");
  }
}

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
  const result = await fetch(`/api/tmdb/search?${params}`)
    .then(async (response) => response.ok ? response.json() : { results: [], error: true })
    .catch(() => ({ results: [], error: true }));
  tmdbSearchCache.set(key, result);
  return result;
}

function openSearchEntry(entry) {
  rememberSearch(globalSearchInput.value);
  searchDialog.close();
  lastRequest = null;
  renderPick(entry);
  location.hash = "#discover";
  navigate();
  byId("pick-title").tabIndex = -1;
  byId("pick-title").focus();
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
      year: entry.year || 2000,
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
  (selected || globalSearchResults.querySelector(".search-result:not(.search-recent)"))?.click();
});
window.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    byId("open-search").click();
  }
  if (event.key === "Escape" && searchDialog.open) searchDialog.close();
});
window.addEventListener("hashchange", navigate);
renderWatchlist();
renderCatalog();
renderExplore();
renderCollections();
renderHomeShelves();
navigate();

