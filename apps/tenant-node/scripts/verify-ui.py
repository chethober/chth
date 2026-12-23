#!/usr/bin/env python3
"""Playwright WCAG AA contrast & visual screenshot verification for tenant-node."""
import argparse
import json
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


def rel_lum(rgb):
    def chan(c):
        v = c / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * chan(rgb[0]) + 0.7152 * chan(rgb[1]) + 0.0722 * chan(rgb[2])


def contrast(fg, bg):
    l1, l2 = rel_lum(fg), rel_lum(bg)
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)


def check_surface(page, url: str, out_path: str, theme: str, lang: str, viewport, min_ratio=4.5, login_pw=None, surface=None):
    page.set_viewport_size(viewport)
    page.goto(url, wait_until="networkidle")
    page.evaluate(
        """({ theme, lang }) => {
            try {
              localStorage.setItem('chth_theme', theme);
              document.cookie = `chth_lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`;
            } catch {}
            document.documentElement.setAttribute('data-theme', theme);
            document.documentElement.classList.toggle('dark', theme === 'dark');
            document.documentElement.classList.toggle('light', theme === 'light');
            document.documentElement.lang = lang;
            document.documentElement.dir = lang === 'fa' || lang === 'ar' ? 'rtl' : 'ltr';
        }""",
        {"theme": theme, "lang": lang},
    )
    page.wait_for_timeout(400)
    if login_pw:
        pw_input = page.locator('input[type="password"]').first
        if pw_input.count() > 0 and pw_input.is_visible():
            pw_input.fill(login_pw)
            pw_input.locator("xpath=ancestor::form").locator('button[type="submit"]').click()
            page.wait_for_timeout(1200)
            # Re-apply theme & lang after auth navigation if needed
            page.evaluate(
                """({ theme, lang }) => {
                    document.documentElement.setAttribute('data-theme', theme);
                    document.documentElement.classList.toggle('dark', theme === 'dark');
                    document.documentElement.classList.toggle('light', theme === 'light');
                    document.documentElement.lang = lang;
                    document.documentElement.dir = lang === 'fa' || lang === 'ar' ? 'rtl' : 'ltr';
                }""",
                {"theme": theme, "lang": lang},
            )
            page.wait_for_timeout(400)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    page.screenshot(path=out_path, full_page=False)

    metrics = page.evaluate(
        """() => {
            const effectiveBg = (el) => {
                let cur = el;
                while (cur) {
                    const bg = getComputedStyle(cur).backgroundColor;
                    const m = bg.match(/rgba?\\([\\d.]+[,\\s]+[\\d.]+[,\\s]+[\\d.]+(?:[,\\s/]+([\\d.]+))?\\)/);
                    const a = m && m[1] !== undefined ? parseFloat(m[1]) : 1;
                    if (bg !== 'transparent' && a > 0.85) return bg;
                    cur = cur.parentElement;
                }
                return getComputedStyle(document.body).backgroundColor;
            };
            const sample = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                return { sel, color: getComputedStyle(el).color, bg: effectiveBg(el) };
            };
            return {
                ws: sample('.ws'),
                card: sample('.ws-card'),
                cardTitle: sample('.ws-card-head h3'),
                sidebar: sample('.ws-sidebar'),
                activeNav: sample('.ws-nav-item[aria-current="page"]'),
                primaryBtn: sample('.chth-btn--primary'),
                bodyBg: getComputedStyle(document.body).backgroundColor,
            };
        }"""
    )

    failures = []
    for key, info in metrics.items():
        if not info or not isinstance(info, dict):
            continue
        fg = parse_rgb(info["color"])
        bg = parse_rgb(info["bg"])
        if not fg or not bg:
            continue
        ratio = contrast(fg, bg)
        if key == "primaryBtn" and ratio < min_ratio:
            failures.append(f"{key} ({info['color']} on {info['bg']}) = {ratio:.2f}")
        elif key == "activeNav" and ratio < min_ratio:
            failures.append(f"{key} ({info['color']} on {info['bg']}) = {ratio:.2f}")
        elif key in ("ws", "card", "cardTitle", "sidebar") and ratio < min_ratio:
            failures.append(f"{key} ({info['color']} on {info['bg']}) = {ratio:.2f}")
    return metrics, failures


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:3001")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--admin-password", default="admin-password-1234")
    ap.add_argument("--desk-password", default="desk-password-1234")
    ap.add_argument("--surface", choices=["admin", "daily", "both"], default="both")
    ap.add_argument("--check-fa-latin", action="store_true")
    args = ap.parse_args()

    allowlist = {
        "CHTH", "ID", "KDS", "QR", "PIN", "SKU", "CSV", "JSON", "URL", "OTP", "API", "OK",
        "EN", "English", "Telegram", "Stripe", "Zarinpal", "POS", "BOM", "CRM", "HR", "RTL",
        "LTR", "SMS", "Ctrl", "B", "kg", "g", "ml", "L", "T1", "CF", "Dr", "Cr", "fa", "en",
        "ar", "ru", "es", "Español", "Русский", "العربية", "فارسی", "JPEG", "PNG", "WebP",
    }

    def find_latin_leaks(page):
        texts = page.evaluate(
            """() => {
                const out = [];
                const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                let node;
                while ((node = walker.nextNode())) {
                    const p = node.parentElement;
                    if (!p) continue;
                    const tag = p.tagName.toLowerCase();
                    if (tag === 'script' || tag === 'style' || tag === 'code' || tag === 'option') continue;
                    const st = getComputedStyle(p);
                    if (st.display === 'none' || st.visibility === 'hidden') continue;
                    const t = (node.textContent || '').trim();
                    if (t) out.push(t);
                }
                return out;
            }"""
        )
        leaks = []
        for t in texts:
            for word in re.findall(r"[A-Za-z][A-Za-z0-9'-]{1,}", t):
                if word not in allowlist and not re.match(r"^[0-9a-f-]+$", word, re.I):
                    leaks.append((word, t[:60]))
        return leaks

    all_failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        if args.check_fa_latin:
            if args.surface in ("admin", "both"):
                ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
                page = ctx.new_page()
                page.goto(f"{args.base_url}/admin", wait_until="networkidle")
                pw_input = page.locator('input[type="password"]').first
                if pw_input.count() > 0 and pw_input.is_visible():
                    pw_input.fill(args.admin_password)
                    pw_input.locator("xpath=ancestor::form").locator('button[type="submit"]').click()
                    page.wait_for_timeout(1200)
                lang_val = page.evaluate("document.documentElement.lang")
                dir_val = page.evaluate("document.documentElement.dir")
                if lang_val != "fa" or dir_val != "rtl":
                    all_failures.append(f"Admin expected default lang=fa dir=rtl, got lang={lang_val} dir={dir_val}")
                for idx in (0, 1, 2, 3, 9, 10):
                    nav_btns = page.locator(".ws-sidebar nav .ws-nav-item")
                    if nav_btns.count() > idx:
                        nav_btns.nth(idx).click()
                        page.wait_for_timeout(500)
                        leaks = find_latin_leaks(page)
                        if leaks:
                            all_failures.append(f"Admin tab {idx} Latin leaks: {leaks[:8]}")
                        else:
                            print(f"OK fa Latin scan admin tab {idx}")
                ctx.close()
            if args.surface in ("daily", "both"):
                ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
                page = ctx.new_page()
                page.goto(f"{args.base_url}/daily", wait_until="networkidle")
                pw_input = page.locator('input[type="password"]').first
                if pw_input.count() > 0 and pw_input.is_visible():
                    pw_input.fill(args.desk_password)
                    pw_input.locator("xpath=ancestor::form").locator('button[type="submit"]').click()
                    page.wait_for_timeout(1200)
                lang_val = page.evaluate("document.documentElement.lang")
                dir_val = page.evaluate("document.documentElement.dir")
                if lang_val != "fa" or dir_val != "rtl":
                    all_failures.append(f"Daily expected default lang=fa dir=rtl, got lang={lang_val} dir={dir_val}")
                # Scan Daily core tabs: pos (0), orders (1), inbox (3), tasks (4), shifts (5)
                for idx in (0, 1, 3, 4, 5):
                    nav_btns = page.locator(".ws-sidebar nav .ws-nav-item")
                    if nav_btns.count() > idx:
                        nav_btns.nth(idx).click()
                        page.wait_for_timeout(500)
                        leaks = find_latin_leaks(page)
                        if leaks:
                            all_failures.append(f"Daily tab {idx} Latin leaks: {leaks[:8]}")
                        else:
                            print(f"OK fa Latin scan daily tab {idx}")
                ctx.close()

        surfaces = []
        if args.surface in ("admin", "both"):
            surfaces.append(("admin", "/admin", args.admin_password))
        if args.surface in ("daily", "both"):
            surfaces.append(("daily", "/daily", args.desk_password))

        for name, path, pw in surfaces:
            for lang in ("fa", "en"):
                for theme in ("light", "dark"):
                    for vp_name, vp in (("desktop", {"width": 1440, "height": 900}), ("mobile", {"width": 390, "height": 844})):
                        ctx = browser.new_context(viewport=vp, locale="fa-IR" if lang == "fa" else "en-US")
                        page = ctx.new_page()
                        out_path = os.path.join(args.out_dir, name, f"{name}-{lang}-{theme}-{vp_name}.png")
                        url = f"{args.base_url}{path}?lang={lang}"
                        _, fails = check_surface(page, url, out_path, theme, lang, vp, login_pw=pw, surface=name)
                        if fails:
                            all_failures.append(f"{name}/{lang}/{theme}/{vp_name}: " + "; ".join(fails))
                        else:
                            print(f"OK {name}/{lang}/{theme}/{vp_name} -> {out_path}")
                        ctx.close()
        browser.close()

    if all_failures:
        print("CONTRAST FAILURES:", file=sys.stderr)
        for f in all_failures:
            print("  -", f, file=sys.stderr)
        sys.exit(1)
    print("All contrast checks passed (>= 4.5:1).")


if __name__ == "__main__":
    main()
