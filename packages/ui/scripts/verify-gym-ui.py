#!/usr/bin/env python3
"""Playwright visual, overflow, 320x568 install-banner clearance, and WCAG AA verification for @chth/ui/gym."""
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
    return (
        float(m.group(1)),
        float(m.group(2)),
        float(m.group(3)),
        float(m.group(4)) if m.group(4) is not None else 1.0,
    )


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


def check_contrast(page, label: str, min_ratio: float = 4.5):
    samples = page.evaluate(
        """() => {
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
                    if (bg && bg[3] > 0) {
                        layers.push(bg);
                        if (bg[3] >= 0.99) break;
                    }
                    cur = cur.parentElement;
                }
                let base = [255, 255, 255, 1];
                for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
                return `rgb(${Math.round(base[0])}, ${Math.round(base[1])}, ${Math.round(base[2])})`;
            };
            const selectors = [
                '.gym-card-title',
                '.gym-card-sub',
                '.gym-btn--primary',
                '.gym-chip--accent',
                '.gym-chip--positive',
                '.gym-bottom-btn.is-active',
                '.gym-sync-pill[data-state="online"]',
                '.gym-offline-banner',
                '.gym-callout',
                '.gym-day-name',
                '.gym-slot.is-done',
                '.gym-slot.is-missed',
                '.gym-share-stat-value',
            ];
            const out = {};
            for (const sel of selectors) {
                const el = document.querySelector(sel);
                if (!el) continue;
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden') continue;
                out[sel] = { color: st.color, bg: effectiveBg(el) };
            }
            return out;
        }"""
    )
    failures = []
    for sel, info in samples.items():
        fg = parse_rgb(info["color"])
        bg = parse_rgb(info["bg"])
        if not fg or not bg:
            continue
        if fg[3] < 0.99:
            fg = blend(fg, bg)
        ratio = contrast(fg, bg)
        if ratio < min_ratio:
            failures.append(f"{label} {sel}: {info['color']} on {info['bg']} = {ratio:.2f}")
    return failures, len(samples)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:3001")
    ap.add_argument("--out-dir", default="docs/screenshots/gym-ui")
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch()

        for lang in ("fa", "en"):
            for theme in ("light", "dark"):
                for vp_name, vp in (("desktop", {"width": 1440, "height": 900}), ("mobile", {"width": 390, "height": 844})):
                    ctx = browser.new_context(viewport=vp, locale="fa-IR" if lang == "fa" else "en-US")
                    page = ctx.new_page()
                    page.goto(f"{args.base_url}/dev/ui?tab=gym&lang={lang}&theme={theme}", wait_until="networkidle")
                    page.wait_for_selector(".gym-week-grid", timeout=10000)
                    page.wait_for_timeout(300)

                    # Verify zero horizontal overflow at 390px
                    if vp["width"] == 390:
                        ov = page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
                        if ov:
                            sw = page.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
                            failures.append(f"Horizontal overflow at gym-ui/{lang}/{theme}/mobile: {sw}")

                    c_fails, n = check_contrast(page, f"gym-ui/{lang}/{theme}/{vp_name}")
                    failures.extend(c_fails)

                    # Expand viewport height for clean full-page screenshot (zero fixed/sticky overlap)
                    full_h = page.evaluate("Math.max(document.documentElement.scrollHeight, window.innerHeight)")
                    page.set_viewport_size({"width": vp["width"], "height": int(full_h)})
                    page.evaluate("window.scrollTo(0, 0)")
                    page.wait_for_timeout(150)

                    out_path = os.path.join(args.out_dir, f"gym-ui-{lang}-{theme}-{vp_name}.png")
                    page.screenshot(path=out_path, full_page=True)
                    print(f"CAPTURED {out_path} ({n} selectors, {len(c_fails)} contrast fails)")
                    ctx.close()

        # Verify GymInstallBanner fits inside 320x568 without horizontal overflow or overlapping topbar CTA
        ctx320 = browser.new_context(viewport={"width": 320, "height": 568}, locale="fa-IR")
        p320 = ctx320.new_page()
        p320.goto(f"{args.base_url}/dev/ui?tab=gym&lang=fa&theme=light", wait_until="networkidle")
        p320.wait_for_selector(".gym-install-banner", timeout=10000)
        ov320 = p320.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        if ov320:
            failures.append("Horizontal overflow at 320x568 with GymInstallBanner visible")
        overlap = p320.evaluate(
            """() => {
                const b = document.querySelector('.gym-install-banner')?.getBoundingClientRect();
                const cta = document.querySelector('.gym-topbar .gym-btn--primary')?.getBoundingClientRect();
                if (!b || !cta) return false;
                return !(b.right <= cta.left || b.left >= cta.right || b.bottom <= cta.top || b.top >= cta.bottom);
            }"""
        )
        if overlap:
            failures.append("GymInstallBanner overlapped primary topbar CTA at 320x568")
        print("OK 320x568 GymInstallBanner clearance check")
        ctx320.close()
        browser.close()

    if failures:
        print("FAILURES:", file=sys.stderr)
        for f in failures:
            print("  -", f, file=sys.stderr)
        sys.exit(1)
    print("All @chth/ui/gym Playwright checks PASSED.")


if __name__ == "__main__":
    main()
