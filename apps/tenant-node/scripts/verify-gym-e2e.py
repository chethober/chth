#!/usr/bin/env python3
"""End-to-end fresh-tenant gym walkthrough, contrast check, overflow check, and screenshots."""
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


def api_json(page, method: str, path: str, body=None, headers=None):
    return page.evaluate(
        """async ({ method, path, body, headers }) => {
            const res = await fetch(path, {
                method,
                credentials: 'include',
                headers: { 'Content-Type': 'application/json', ...(headers || {}) },
                body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
            });
            const text = await res.text();
            let json = null;
            try { json = JSON.parse(text); } catch {}
            return { ok: res.ok, status: res.status, json, text };
        }""",
        {"method": method, "path": path, "body": body, "headers": headers or {}},
    )


def set_theme_lang(page, theme: str, lang: str):
    page.evaluate(
        """({ theme, lang }) => {
            localStorage.setItem('chth_theme', theme);
            document.cookie = `chth_lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`;
            document.documentElement.setAttribute('data-theme', theme);
            document.documentElement.classList.toggle('dark', theme === 'dark');
            document.documentElement.classList.toggle('light', theme === 'light');
        }""",
        {"theme": theme, "lang": lang},
    )
    page.wait_for_timeout(200)


def toggle_ui_locale(page, target_lang: str):
    sel = page.locator("select:has(option[value='fa']):has(option[value='en'])").first
    if sel.count() > 0 and sel.is_visible():
        if sel.input_value() != target_lang:
            sel.select_option(target_lang)
            page.wait_for_timeout(450)
        return
    current_lang = page.evaluate("document.documentElement.lang") or "fa"
    if current_lang != target_lang:
        lbl = "EN" if target_lang == "en" else "فا"
        btn = page.locator(f"button:has-text('{lbl}')").first
        if btn.count() > 0 and btn.is_visible():
            btn.click()
            page.wait_for_timeout(450)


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
    ap.add_argument("--out-dir", default="docs/screenshots/gym-vertical")
    ap.add_argument("--admin-password", default="admin-password-1234")
    ap.add_argument("--desk-password", default="desk-password-1234")
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    failures = []
    console_errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        admin_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        page = admin_ctx.new_page()
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.goto(f"{args.base_url}/admin", wait_until="networkidle")

        me = api_json(page, "GET", "/api/auth/session", headers={"X-CHTH-Surface": "admin"})
        assert me["ok"] and me["json"] is not None, f"session failed: {me}"
        if me["json"].get("setupRequired"):
            setup = api_json(
                page,
                "POST",
                "/api/auth/setup",
                body={
                    "businessName": "باشگاه نمونه",
                    "adminPassword": args.admin_password,
                    "deskPassword": args.desk_password,
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert setup["ok"], f"setup failed: {setup}"
        else:
            login = api_json(
                page,
                "POST",
                "/api/auth/login",
                body={"password": args.admin_password, "workspace": "admin"},
                headers={"X-CHTH-Surface": "admin"},
            )
            assert login["ok"], f"admin login failed: {login}"

        # Seed gym data idempotently
        api_json(page, "PUT", "/api/settings", body={"business_name": "باشگاه نمونه", "currency": "IRT", "enabled_modules_json": '["gym","service"]'}, headers={"X-CHTH-Surface": "admin"})
        custs = api_json(page, "GET", "/api/customers", headers={"X-CHTH-Surface": "admin"})
        if custs["ok"] and custs["json"].get("data"):
            cust_id = custs["json"]["data"][0]["id"]
        else:
            cr = api_json(page, "POST", "/api/customers", body={"name": "سارا نمونه", "phone": "09121112233"}, headers={"X-CHTH-Surface": "admin"})
            cust_id = cr["json"]["id"]
        plans = api_json(page, "GET", "/api/modules/gym/plans?all=1", headers={"X-CHTH-Surface": "admin"})
        plan_id = None
        if plans["ok"] and plans["json"].get("data"):
            plan_id = plans["json"]["data"][0]["id"]
        else:
            pl1 = api_json(page, "POST", "/api/modules/gym/plans", body={"name": "ماهانه ۱۲ جلسه", "description": "دسترسی کامل سالن و برنامه اختصاصی", "price_toman": 1800000, "duration_days": 30, "session_limit": 12}, headers={"X-CHTH-Surface": "admin"})
            api_json(page, "POST", "/api/modules/gym/plans", body={"name": "فصلی نامحدود", "description": "تردد نامحدود ۹۰ روزه + مشاوره مربی", "price_toman": 4900000, "duration_days": 90}, headers={"X-CHTH-Surface": "admin"})
            plan_id = pl1["json"]["id"]

        mems = api_json(page, "GET", "/api/modules/gym/memberships", headers={"X-CHTH-Surface": "admin"})
        if mems["ok"] and not mems["json"].get("data") and plan_id:
            api_json(page, "POST", "/api/modules/gym/memberships", body={"customer_id": cust_id, "plan_id": plan_id, "external_payment_ref": "POS-104"}, headers={"X-CHTH-Surface": "admin"})

        exs = api_json(page, "GET", "/api/modules/gym/exercises", headers={"X-CHTH-Surface": "admin"})
        ex_id = exs["json"]["data"][0]["id"] if exs["ok"] and exs["json"].get("data") else None
        if not ex_id:
            ex_r = api_json(page, "POST", "/api/modules/gym/exercises", body={"name": "اسکات هالتر", "muscle_group": "quadriceps", "equipment": "barbell"}, headers={"X-CHTH-Surface": "admin"})
            ex_id = ex_r["json"]["id"]

        prgs = api_json(page, "GET", "/api/modules/gym/programs", headers={"X-CHTH-Surface": "admin"})
        if prgs["ok"] and not prgs["json"].get("programs"):
            api_json(page, "POST", "/api/modules/gym/programs", body={"title": "قدرتی ۸ هفته‌ای", "goal": "strength", "difficulty": "intermediate", "weeks": 8, "is_public": True, "exercises": [{"exercise_id": ex_id, "target_sets": 4, "target_reps": 8}]}, headers={"X-CHTH-Surface": "admin"})
            api_json(page, "POST", "/api/modules/gym/programs", body={"title": "چربی‌سوزی ترکیبی", "goal": "fat_loss", "difficulty": "beginner", "weeks": 6, "is_public": True}, headers={"X-CHTH-Surface": "admin"})

        eqs = api_json(page, "GET", "/api/modules/gym/equipment", headers={"X-CHTH-Surface": "admin"})
        if eqs["ok"] and not eqs["json"].get("data"):
            eq_r = api_json(page, "POST", "/api/modules/gym/equipment", body={"name": "تردمیل شماره ۲", "zone": "cardio"}, headers={"X-CHTH-Surface": "admin"})
            api_json(page, "POST", "/api/modules/gym/maintenance", body={"equipment_id": eq_r["json"]["id"], "issue": "سرویس دوره‌ای تسمه"}, headers={"X-CHTH-Surface": "admin"})

        # Admin screenshots
        page.goto(f"{args.base_url}/admin", wait_until="networkidle")
        page.locator("button:has-text('باشگاه'), button:has-text('Gym')").first.click()
        page.wait_for_timeout(500)
        set_theme_lang(page, "light", "fa")
        toggle_ui_locale(page, "fa")
        page.screenshot(path=f"{args.out_dir}/admin-fa-light-1440.png", full_page=True)
        failures += check_contrast(page, "admin-fa-light", ["h1", "h2", ".chth-btn--primary"])

        set_theme_lang(page, "dark", "en")
        toggle_ui_locale(page, "en")
        page.screenshot(path=f"{args.out_dir}/admin-en-dark-1440.png", full_page=True)
        failures += check_contrast(page, "admin-en-dark", ["h1", "h2", ".chth-btn--primary"])

        # Desk login + check-in + anti-passback check
        desk_ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="fa-IR")
        desk_page = desk_ctx.new_page()
        desk_page.goto(f"{args.base_url}/daily", wait_until="networkidle")
        d_login = api_json(desk_page, "POST", "/api/auth/login", body={"password": args.desk_password, "workspace": "desk"}, headers={"X-CHTH-Surface": "desk"})
        assert d_login["ok"], f"desk login failed: {d_login}"
        chk1 = api_json(desk_page, "POST", "/api/modules/gym/checkin", body={"identifier": "09121112233"}, headers={"X-CHTH-Surface": "desk"})
        if chk1["ok"]:
            chk_dup = api_json(desk_page, "POST", "/api/modules/gym/checkin", body={"identifier": "09121112233"}, headers={"X-CHTH-Surface": "desk"})
            assert chk_dup["status"] == 409, f"expected 409 anti-passback, got {chk_dup}"

        desk_page.set_viewport_size({"width": 1440, "height": 900})
        desk_page.goto(f"{args.base_url}/daily", wait_until="networkidle")
        desk_page.locator("button:has-text('ورود'), button:has-text('Gym')").first.click()
        desk_page.wait_for_timeout(500)
        set_theme_lang(desk_page, "dark", "en")
        toggle_ui_locale(desk_page, "en")
        desk_page.screenshot(path=f"{args.out_dir}/desk-en-dark-1440.png", full_page=True)

        desk_page.set_viewport_size({"width": 390, "height": 844})
        set_theme_lang(desk_page, "light", "fa")
        toggle_ui_locale(desk_page, "fa")
        desk_page.wait_for_timeout(400)
        desk_page.screenshot(path=f"{args.out_dir}/desk-fa-light-390.png", full_page=True)
        ov = desk_page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if ov > 2:
            failures.append(f"desk-fa-light-390 overflow: {ov}px")

        # Public /gym screenshots
        pub_ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="fa-IR")
        pub_page = pub_ctx.new_page()
        pub_page.goto(f"{args.base_url}/gym", wait_until="networkidle")
        set_theme_lang(pub_page, "light", "fa")
        toggle_ui_locale(pub_page, "fa")
        pub_page.wait_for_timeout(500)
        pub_page.screenshot(path=f"{args.out_dir}/public-fa-light-390.png", full_page=True)
        ov = pub_page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if ov > 2:
            failures.append(f"public-fa-light-390 overflow: {ov}px")
        failures += check_contrast(pub_page, "public-fa-light", [".sf-hero h1", ".sf-pill-btn--primary"])

        set_theme_lang(pub_page, "dark", "fa")
        pub_page.screenshot(path=f"{args.out_dir}/public-fa-dark-390.png", full_page=True)
        failures += check_contrast(pub_page, "public-fa-dark", [".sf-hero h1", ".sf-pill-btn--primary"])

        pub_page.set_viewport_size({"width": 1440, "height": 900})
        set_theme_lang(pub_page, "light", "en")
        toggle_ui_locale(pub_page, "en")
        pub_page.screenshot(path=f"{args.out_dir}/public-en-light-1440.png", full_page=True)
        set_theme_lang(pub_page, "dark", "en")
        pub_page.screenshot(path=f"{args.out_dir}/public-en-dark-1440.png", full_page=True)

        browser.close()

    if failures:
        print("FAILURES:")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    if console_errors:
        print("CONSOLE ERRORS:", len(console_errors))
        for e in console_errors[:10]:
            print(" -", e)
    print("OK: gym e2e verification passed, 8 screenshots written to", args.out_dir)


if __name__ == "__main__":
    main()
