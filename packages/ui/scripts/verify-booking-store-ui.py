#!/usr/bin/env python3
"""Verify /dev/ui?tab=booking and ?tab=store contrast, overflow, and capture 8 screenshots."""
import argparse
import os
import re
import sys

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "/opt/ms-playwright")
from playwright.sync_api import sync_playwright


def parse_rgb(value: str):
    m = re.match(r"rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)", value or "")
    if not m:
        return None
    return (float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4)) if m.group(4) is not None else 1.0)


def blend(fg, bg):
    a = fg[3]
    return (fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1.0)


def rel_lum(rgb):
    def chan(c):
        v = c / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * chan(rgb[0]) + 0.7152 * chan(rgb[1]) + 0.0722 * chan(rgb[2])


def contrast(fg, bg):
    l1, l2 = rel_lum(fg), rel_lum(bg)
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)


def check_contrast(page, label: str, selectors, min_ratio: float = 4.5):
    samples = page.evaluate(
        """(selectors) => {
            const parseRgba = (s) => {
                const m = (s || '').match(/rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,\\s/]+([\\d.]+))?\\s*\\)/);
                if (!m) return null;
                return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), m[4] !== undefined ? parseFloat(m[4]) : 1];
            };
            const blend = (fg, bg) => {
                const a = fg[3];
                return [fg[0]*a + bg[0]*(1-a), fg[1]*a + bg[1]*(1-a), fg[2]*a + bg[2]*(1-a), 1];
            };
            const effectiveBg = (el) => {
                const layers = [];
                let cur = el;
                while (cur) {
                    const bg = parseRgba(getComputedStyle(cur).backgroundColor);
                    if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 0.99) break; }
                    cur = cur.parentElement;
                }
                let base = [255, 255, 255, 1];
                for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
                return `rgb(${Math.round(base[0])}, ${Math.round(base[1])}, ${Math.round(base[2])})`;
            };
            const out = {};
            for (const sel of selectors) {
                const el = document.querySelector(sel);
                if (!el) continue;
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden') continue;
                out[sel] = { color: st.color, bg: effectiveBg(el) };
            }
            return out;
        }""",
        selectors,
    )
    fails = []
    for sel, info in samples.items():
        fg = parse_rgb(info["color"])
        bg = parse_rgb(info["bg"])
        if not fg or not bg:
            continue
        if fg[3] < 0.99:
            fg = blend(fg, bg)
        ratio = contrast(fg, bg)
        if ratio < min_ratio:
            fails.append(f"{label} {sel}: {info['color']} on {info['bg']} = {ratio:.2f}")
    return fails


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:3001")
    ap.add_argument("--out-dir", default="docs/screenshots/booking-store-ui")
    args = ap.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)

    views = [
        ("booking", "fa", "light", 390, 844),
        ("booking", "fa", "dark", 390, 844),
        ("booking", "en", "light", 1440, 900),
        ("booking", "en", "dark", 1440, 900),
        ("store", "fa", "light", 390, 844),
        ("store", "fa", "dark", 390, 844),
        ("store", "en", "light", 1440, 900),
        ("store", "en", "dark", 1440, 900),
    ]

    booking_sels = [".bk-service-title", ".bk-service-price", ".bk-date-chip[aria-pressed='true']", ".bk-cal-day[aria-pressed='true']", ".bk-slot[aria-pressed='true']", ".bk-confirm-card .chth-btn--primary"]
    store_sels = [".st-card-title", ".st-price", ".st-stock-toggle", ".bs-pill--warning", ".bs-pill--positive", ".bs-pill--danger", ".st-card-foot .chth-btn--primary"]
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        for tab, lang, theme, w, h in views:
            ctx = browser.new_context(viewport={"width": w, "height": h})
            page = ctx.new_page()
            url = f"{args.base_url}/dev/ui?tab={tab}&lang={lang}&theme={theme}"
            page.goto(url, wait_until="networkidle")
            page.wait_for_timeout(400)
            name = f"{tab}-{lang}-{theme}-{w}.png"
            page.screenshot(path=os.path.join(args.out_dir, name), full_page=True)
            if w <= 390:
                ov = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                if ov > 2:
                    failures.append(f"{name}: horizontal overflow {ov}px")
            sels = booking_sels if tab == "booking" else store_sels
            failures += check_contrast(page, name, sels)
            ctx.close()
        browser.close()

    if failures:
        print("FAILURES:")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    print(f"OK: {len(views)} screenshots captured in {args.out_dir}, 0 contrast/overflow failures")


if __name__ == "__main__":
    main()
