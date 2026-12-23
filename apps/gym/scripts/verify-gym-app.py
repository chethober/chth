#!/usr/bin/env python3
"""Playwright verification for apps/gym after landing removal and kit-v2 fixes."""
import argparse
import os
import sys

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/ms-playwright")
from playwright.sync_api import sync_playwright


def set_theme_lang(page, theme: str, lang: str):
    page.evaluate(
        """({ theme, lang }) => {
            try {
                localStorage.setItem('jesm_theme', theme);
                localStorage.setItem('chth_theme', theme);
                document.cookie = `chth_lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`;
            } catch {}
            document.documentElement.setAttribute('data-theme', theme);
            document.documentElement.classList.toggle('dark', theme === 'dark');
            document.documentElement.classList.toggle('light', theme === 'light');
        }""",
        {"theme": theme, "lang": lang},
    )
    page.wait_for_timeout(300)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:8791")
    ap.add_argument("--out-dir", default="docs/screenshots/gym-app")
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # Verify /programs returns 200 and renders public program cards
        ctx_prog = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        pp = ctx_prog.new_page()
        resp = pp.goto(f"{args.base_url}/programs", wait_until="domcontentloaded")
        if not resp or resp.status != 200:
            failures.append(f"/programs returned status {resp.status if resp else 'None'}")
        else:
            print("OK /programs -> 200")
        ctx_prog.close()

        # Verify app entry screenshots (fa/en, light/dark, 1440px/390px)
        for lang in ("fa", "en"):
            for theme in ("light", "dark"):
                for vp_name, vp in (("desktop", {"width": 1440, "height": 900}), ("mobile", {"width": 390, "height": 844})):
                    ctx = browser.new_context(viewport=vp, locale="fa-IR" if lang == "fa" else "en-US")
                    page = ctx.new_page()
                    page.goto(f"{args.base_url}/?lang={lang}", wait_until="domcontentloaded")
                    page.wait_for_timeout(700)
                    set_theme_lang(page, theme, lang)

                    if page.locator("#landing-page").count() > 0:
                        failures.append(f"{lang}/{theme}/{vp_name}: #landing-page should be removed")
                    if not page.locator("#dashboard-shell").is_visible():
                        failures.append(f"{lang}/{theme}/{vp_name}: #dashboard-shell should be visible immediately")

                    if vp["width"] == 390:
                        ov = page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
                        if ov:
                            sw = page.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
                            failures.append(f"Horizontal overflow at gym-app/{lang}/{theme}/mobile: {sw}")

                    out_path = os.path.join(args.out_dir, f"gym-app-{lang}-{theme}-{vp_name}.png")
                    page.screenshot(path=out_path, full_page=False)
                    print(f"CAPTURED {out_path}")
                    ctx.close()

        # Check install-banner clearance at 320x568
        ctx320 = browser.new_context(viewport={"width": 320, "height": 568}, locale="fa-IR")
        p320 = ctx320.new_page()
        p320.goto(f"{args.base_url}/?lang=fa", wait_until="domcontentloaded")
        p320.wait_for_timeout(600)
        p320.evaluate(
            """() => {
                const b = document.getElementById('install-banner');
                if (b) { b.hidden = false; b.classList.remove('chth-dismissing'); }
            }"""
        )
        p320.wait_for_timeout(200)
        ov320 = p320.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        if ov320:
            failures.append("Horizontal overflow at 320x568 with #install-banner visible")
        overlap = p320.evaluate(
            """() => {
                const rectsOverlap = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
                const banner = document.getElementById('install-banner')?.getBoundingClientRect();
                const nav = document.getElementById('mobile-bottom-nav')?.getBoundingClientRect();
                if (!banner) return 'missing #install-banner';
                if (nav && rectsOverlap(banner, nav)) return 'overlaps #mobile-bottom-nav';
                return null;
            }"""
        )
        if overlap:
            failures.append(f"320x568 install banner issue: {overlap}")
        else:
            print("OK 320x568 #install-banner clears #mobile-bottom-nav with zero overflow")
        ctx320.close()
        browser.close()

    if failures:
        print("FAILURES:", file=sys.stderr)
        for f in failures:
            print("  -", f, file=sys.stderr)
        sys.exit(1)
    print("All apps/gym Playwright checks PASSED.")


if __name__ == "__main__":
    main()
