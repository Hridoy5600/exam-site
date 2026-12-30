"""Replace the __SITE_URL__ placeholder with your real public URL.
Usage:  python tools/set_domain.py https://your-site.pages.dev
Run once after you know the final address (needed for canonical, sitemap, robots, Open Graph)."""
import sys, pathlib
if len(sys.argv) != 2 or not sys.argv[1].startswith("https://"):
    sys.exit("Usage: python tools/set_domain.py https://your-domain")
url = sys.argv[1].rstrip("/")
root = pathlib.Path(__file__).resolve().parent.parent
n = 0
for f in list(root.glob("*.html")) + [root / "robots.txt", root / "sitemap.xml"]:
    t = f.read_text(encoding="utf8")
    if "__SITE_URL__" in t:
        f.write_text(t.replace("__SITE_URL__", url), encoding="utf8"); n += 1
print(f"Updated {n} files with {url}")
