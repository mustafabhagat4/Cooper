import json
import unittest
from pathlib import Path
from film_pulse import rank

ROOT = Path(__file__).parent
CATALOG = json.loads((ROOT / "catalog.json").read_text(encoding="utf8"))
COLLECTIONS = json.loads((ROOT / "collections.json").read_text(encoding="utf8"))

class DiscoveryTests(unittest.TestCase):
    def test_catalog_identity(self):
        self.assertGreaterEqual(len(CATALOG), 100)
        for keys in [("slug",), ("media_type", "id")]:
            identities = [tuple(item[k] for k in keys) for item in CATALOG]
            self.assertEqual(len(identities), len(set(identities)))
        for item in CATALOG:
            self.assertTrue(item["reason"] and item["traits"])
            self.assertTrue(item.get("context") or item.get("tradeoff"))
            self.assertTrue(item["poster"].startswith("https://image.tmdb.org/"))

    def test_collections(self):
        slugs = {item["slug"] for item in CATALOG}
        self.assertEqual(len(COLLECTIONS), len({c["slug"] for c in COLLECTIONS}))
        for collection in COLLECTIONS:
            films = collection["films"]
            self.assertGreaterEqual(len(films), 5)
            self.assertEqual(len(films), len(set(films)))
            self.assertTrue(set(films) <= slugs)
            self.assertTrue(set(collection["covers"]) <= set(films))

    def test_recommendations(self):
        for query in ["A quiet city night", "Gentle comedy about friendship", "science fiction", "slow burn"]:
            self.assertTrue(rank(CATALOG, query))
        self.assertTrue(any(item["title"] == "Interstellar" for _, item, _ in rank(CATALOG, "space science fiction")))
        for _, item, _ in rank(CATALOG, "science fiction", max_minutes=100):
            self.assertIsNotNone(item["minutes"])
            self.assertLessEqual(item["minutes"], 100)

if __name__ == "__main__":
    unittest.main()
