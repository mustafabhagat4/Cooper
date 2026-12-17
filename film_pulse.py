import argparse
import json
import re
from pathlib import Path


CATALOG = Path(__file__).with_name("catalog.json")
PHRASES = {
    "city": ("city", "urban", "streets"),
    "night": ("night", "after dark"),
    "quiet": ("quiet", "gentle", "unhurried", "calm", "peaceful"),
    "routine": ("routine", "ritual", "ordinary life", "everyday"),
    "connection": ("connection", "friendship", "human warmth"),
    "romance": ("romance", "romantic"),
    "anxiety": ("anxiety", "anxious", "frantic", "stressful"),
    "comedy": ("comedy", "funny", "humor"),
    "mystery": ("mystery", "investigation", "detective"),
    "work": ("work", "working day", "workplace"),
    "place": ("place", "architecture", "buildings", "sense of place"),
    "journey": ("journey", "road trip", "travel"),
    "sf": ("science fiction", "sci fi", "space opera", "sci-fi"),
    "horror": ("horror", "scary", "frightening"),
    "suspense": ("suspense", "tense", "tension", "thriller"),
    "crime": ("crime", "heist", "gangster"),
    "psychological": ("psychological", "mind games"),
    "reality": ("reality", "dream", "dreams", "surreal"),
    "time": ("time travel", "time loop", "memory"),
    "space": ("space", "astronaut", "spaceship"),
    "lonely": ("lonely", "loneliness", "solitude"),
    "visual": ("visually striking", "beautiful visuals", "visual"),
    "animation": ("animation", "animated", "anime"),
    "world": ("world cinema", "international", "foreign language"),
    "classic": ("classic", "classics"),
    "filmmaking": ("filmmaking", "films about film"),
    "comfort": ("comfort", "heartwarming", "cozy", "cosy"),
    "family": ("family", "families"),
    "philosophy": ("philosophy", "existential"),
    "slow": ("slow burn", "slow paced"),
}


def words(value):
    return re.sub(r"[^\w]+", " ", value.casefold()).strip()


def includes(text, phrase):
    return f" {words(phrase)} " in f" {text} "


def rank(catalog, brief, reference=None, avoid=(), max_minutes=None, kind=None, seen=()):
    request = words(brief)
    desired, reduced = set(), set()
    for trait, phrases in PHRASES.items():
        for phrase in phrases:
            if any(includes(request, f"{modifier} {phrase}") for modifier in ("less", "no", "avoid", "without")):
                reduced.add(trait)
            elif includes(request, phrase):
                desired.add(trait)
    desired -= reduced

    reference_title = words(reference) if reference else None
    anchor = next((film for film in catalog if words(film["title"]) == reference_title), None)
    if reference and anchor is None:
        raise ValueError("Reference title is missing from the pilot catalog. Use --list to see its titles.")
    excluded = {words(title) for title in seen} | {reference_title}
    hard_exclusions = {words(trait) for trait in avoid}
    results = []
    for item in catalog:
        if words(item["title"]) in excluded or (kind and item["kind"] != kind):
            continue
        if max_minutes is not None and (not item.get("minutes") or item["minutes"] > max_minutes):
            continue
        traits = item["traits"]
        if any(traits.get(trait, 0) > 0 for trait in hard_exclusions):
            continue
        matches = {trait for trait in desired if traits.get(trait, 0) > 0}
        shared = set(anchor["traits"]) & set(traits) if anchor and not desired else set()
        signal = sum(traits[trait] * 2 for trait in matches)
        signal += sum(min(traits[trait], anchor["traits"][trait]) for trait in shared)
        score = signal - sum(3 * traits.get(trait, 0) for trait in reduced)
        if signal and score > 0:
            results.append((score, item, sorted(matches or shared)))
    return sorted(results, key=lambda result: (-result[0], result[1]["title"]))


def main():
    parser = argparse.ArgumentParser(description="Find a film or series in the Film Pulse pilot catalog.")
    parser.add_argument("brief", nargs="?")
    parser.add_argument("--like", help="Reference title in the catalog")
    parser.add_argument("--seen", action="append", default=[], help="Exclude this title. Repeat as needed.")
    parser.add_argument("--avoid", action="append", choices=sorted(PHRASES), default=[], help="Exclude a tagged trait.")
    parser.add_argument("--max-minutes", type=int, help="Maximum film runtime or series premiere runtime.")
    parser.add_argument("--kind", choices=("film", "series"))
    parser.add_argument("--list", action="store_true", help="Show all catalog titles.")
    args = parser.parse_args()
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    if args.list:
        for item in catalog:
            print(f"{item['title']} ({item['year']}) | {item['kind']}")
        return
    if not args.brief and not args.like:
        parser.error("Provide a brief, a reference title with --like, or --list.")
    if args.max_minutes is not None and args.max_minutes < 1:
        parser.error("--max-minutes must be positive.")
    try:
        results = rank(catalog, args.brief or "", args.like, args.avoid, args.max_minutes, args.kind, args.seen)
    except ValueError as error:
        parser.error(str(error))
    if not results:
        print("The pilot catalog has no strong match for this brief.")
        return
    _, pick, matches = results[0]
    duration = (f"{pick['minutes']} min" + (" per episode" if pick["kind"] == "series" else "")) if pick.get("minutes") else "Runtime unavailable"
    print(f"{pick['title']} ({pick['year']}) | {duration}")
    print(f"Matched qualities: {', '.join(matches)}")
    print(pick["reason"])
    print(f"Trade-off: {pick['tradeoff']}")
    print(f"Reference: {pick['source']}")


if __name__ == "__main__":
    main()
