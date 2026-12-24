#!/usr/bin/env python3
"""E2E verification and screenshot capture for Admin Module Layout Composer (#21)."""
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


def set_theme(page, theme: str):
    page.evaluate(
        """(theme) => {
            localStorage.setItem('chth_theme', theme);
            document.documentElement.setAttribute('data-theme', theme);
            document.documentElement.classList.toggle('dark', theme === 'dark');
            document.documentElement.classList.toggle('light', theme === 'light');
        }""",
        theme,
    )
    page.wait_for_timeout(250)


def set_ui_locale(page, target_lang: str):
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


def check_overflow(page, label: str):
    ov = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1")
    if ov:
        sw = page.evaluate("document.documentElement.scrollWidth")
        cw = page.evaluate("document.documentElement.clientWidth")
        return f"{label} horizontal overflow: scrollWidth={sw} > clientWidth={cw}"
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:3001")
    ap.add_argument("--out-dir", default="docs/screenshots/module-composer")
    ap.add_argument("--admin-password", default="admin-password-1234")
    ap.add_argument("--desk-password", default="desk-password-1234")
    args = ap.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        admin_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        page = admin_ctx.new_page()
        page.goto(f"{args.base_url}/admin", wait_until="networkidle")

        me = api_json(page, "GET", "/api/auth/session", headers={"X-CHTH-Surface": "admin"})
        assert me["ok"], f"session failed: {me}"
        if me["json"].get("setupRequired"):
            s = api_json(
                page,
                "POST",
                "/api/auth/setup",
                body={
                    "businessName": "مجموعه ترکیبی",
                    "adminPassword": args.admin_password,
                    "deskPassword": args.desk_password,
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert s["ok"], f"setup failed: {s}"
        else:
            l = api_json(
                page,
                "POST",
                "/api/auth/login",
                body={"password": args.admin_password, "workspace": "admin"},
                headers={"X-CHTH-Surface": "admin"},
            )
            assert l["ok"], f"login failed: {l}"

        api_json(
            page,
            "PUT",
            "/api/settings",
            body={
                "business_name": "مجموعه ترکیبی",
                "tagline": "کافه، فروشگاه، باشگاه و رزرو آنلاین",
                "currency": "IRT",
                "enabled_modules_json": '["cafe","gym","service","store"]',
            },
            headers={"X-CHTH-Surface": "admin"},
        )

        # Seed minimal catalog across cafe, store, service + a gym plan
        cat_cafe = api_json(page, "POST", "/api/catalog/categories", body={"name": "نوشیدنی گرم"}, headers={"X-CHTH-Surface": "admin"})
        cat_store = api_json(page, "POST", "/api/catalog/categories", body={"name": "دانه قهوه"}, headers={"X-CHTH-Surface": "admin"})
        cat_svc = api_json(page, "POST", "/api/catalog/categories", body={"name": "کارگاه‌ها"}, headers={"X-CHTH-Surface": "admin"})
        assert cat_cafe["ok"] and cat_store["ok"] and cat_svc["ok"], f"cat seed failed: {cat_cafe} {cat_store} {cat_svc}"
        cafe_cid = (cat_cafe.get("json") or {}).get("id")
        store_cid = (cat_store.get("json") or {}).get("id")
        svc_cid = (cat_svc.get("json") or {}).get("id")

        r1 = api_json(page, "POST", "/api/catalog/items", body={"name": "لاته تخصصی", "description": "اسپرسو دبل با شیر بخارداده‌شده", "category_id": cafe_cid, "item_type": "menu_item", "base_price": 120000, "is_in_stock": 1}, headers={"X-CHTH-Surface": "admin"})
        r2 = api_json(page, "POST", "/api/catalog/items", body={"name": "قهوه دمی اتیوپی", "description": "رست متوسط، بسته ۲۵۰ گرمی", "category_id": store_cid, "item_type": "physical", "base_price": 480000, "stock_qty": 12, "is_in_stock": 1, "track_inventory": True, "requires_shipping": True}, headers={"X-CHTH-Surface": "admin"})
        r3 = api_json(page, "POST", "/api/catalog/items", body={"name": "کارگاه لاته آرت", "description": "آموزش عملی ۶۰ دقیقه‌ای", "category_id": svc_cid, "item_type": "service", "base_price": 750000, "duration_minutes": 60, "is_in_stock": 1}, headers={"X-CHTH-Surface": "admin"})
        r4 = api_json(page, "POST", "/api/modules/gym/plans", body={"name": "عضویت ماهانه", "duration_days": 30, "price_toman": 1500000}, headers={"X-CHTH-Surface": "admin"})
        assert r1["ok"] and r2["ok"] and r3["ok"] and r4["ok"], f"item seed failed: {r1} {r2} {r3} {r4}"

        # Seed custom layout: store.catalog BEFORE cafe.menu on /, gym & book first in Daily
        layout_res = api_json(page, "GET", "/api/modules/layout", headers={"X-CHTH-Surface": "admin"})
        assert layout_res["ok"], f"GET layout failed: {layout_res}"
        layout = layout_res["json"]["data"]["layout"]
        pub_ids = [b for b in layout["publicBlocks"] if b["id"] not in ("hero", "store.catalog", "cafe.menu", "announcement")]
        layout["publicBlocks"] = [
            {"id": "hero", "enabled": True, "settings": {"eyebrow": "صفحه چندماژوله"}},
            {"id": "store.catalog", "enabled": True, "settings": {"heading": "محصولات ویژه فروشگاه", "maxItems": 6}},
            {"id": "cafe.menu", "enabled": True, "settings": {"heading": "منوی کافه", "maxItems": 6, "showCategories": True}},
            *pub_ids,
        ]
        daily_rest = [t for t in layout["dailyTabs"] if t["id"] not in ("gym", "book")]
        layout["dailyTabs"] = [
            {"id": "gym", "enabled": True},
            {"id": "book", "enabled": True},
            *daily_rest,
        ]

        # Save draft first, verify draft state, then publish
        draft_save = api_json(
            page,
            "PUT",
            "/api/modules/layout",
            body={"enabledModules": ["cafe", "gym", "service", "store"], "layout": layout, "mode": "draft"},
            headers={"X-CHTH-Surface": "admin"},
        )
        assert draft_save["ok"] and draft_save["json"]["data"]["hasDraft"], f"save draft failed: {draft_save}"

        pub_save = api_json(page, "POST", "/api/modules/layout/publish", headers={"X-CHTH-Surface": "admin"})
        assert pub_save["ok"], f"publish failed: {pub_save}"

        # 1-4: Admin Module Layout Editor screenshots (fa/en, light/dark, 1440/390)
        page.goto(f"{args.base_url}/admin", wait_until="networkidle")
        page.wait_for_timeout(400)
        page.locator("button:has-text('تنظیمات'), button:has-text('Settings')").first.click()
        page.wait_for_timeout(500)
        composer = page.locator("text=مدیریت ماژول‌ها و صفحه‌ساز").first
        if composer.count() > 0:
            composer.scroll_into_view_if_needed()
            page.wait_for_timeout(250)

        set_ui_locale(page, "fa")
        set_theme(page, "light")
        page.set_viewport_size({"width": 1440, "height": 900})
        page.wait_for_timeout(300)

        # Verify SchemaForm settings Drawer opens and closes cleanly
        gear = page.locator(".ws-sortable-row button[aria-label*='تنظیمات'], .ws-sortable-row button[aria-label*='settings']").first
        if gear.count() > 0 and gear.is_visible():
            gear.click()
            dialog = page.locator("[role='dialog']").first
            dialog.wait_for(state="visible", timeout=5000)
            dialog.locator("button:has-text('انصراف'), button:has-text('Cancel'), button:has-text('بستن'), button:has-text('Close')").first.click()
            page.wait_for_timeout(250)

        page.screenshot(path=f"{args.out_dir}/admin-composer-fa-light-1440.png", full_page=False)
        failures.extend(check_contrast(page, "admin-fa-light", [".ws-card-head h3", ".ws-sortable-title", ".chth-btn--primary"]))

        set_theme(page, "dark")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{args.out_dir}/admin-composer-fa-dark-1440.png", full_page=False)
        failures.extend(check_contrast(page, "admin-fa-dark", [".ws-card-head h3", ".ws-sortable-title", ".chth-btn--primary"]))

        set_ui_locale(page, "en")
        set_theme(page, "light")
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(350)
        composer_en = page.locator("text=Modules & Page Composer").first
        if composer_en.count() > 0:
            composer_en.scroll_into_view_if_needed()
            page.wait_for_timeout(250)
        ov = check_overflow(page, "admin-composer-en-390")
        if ov:
            failures.append(ov)
        page.screenshot(path=f"{args.out_dir}/admin-composer-en-light-390.png", full_page=False)

        set_theme(page, "dark")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{args.out_dir}/admin-composer-en-dark-390.png", full_page=False)

        # 5-6: Public multi-module composed home (assert store.catalog BEFORE cafe.menu)
        pub_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        pub = pub_ctx.new_page()
        pub.goto(f"{args.base_url}/", wait_until="networkidle")
        pub.wait_for_timeout(900)
        block_order = pub.evaluate("Array.from(document.querySelectorAll('[data-block-id]')).map(el => el.getAttribute('data-block-id'))")
        print("Public block order:", block_order)
        assert "store.catalog" in block_order and "cafe.menu" in block_order, f"missing blocks in {block_order}"
        assert block_order.index("store.catalog") < block_order.index("cafe.menu"), f"expected store.catalog before cafe.menu, got {block_order}"

        set_ui_locale(pub, "fa")
        set_theme(pub, "light")
        pub.screenshot(path=f"{args.out_dir}/public-home-fa-light-1440.png", full_page=False)
        failures.extend(check_contrast(pub, "public-fa-light", [".sf-section h2", ".sf-pill-btn--primary"]))

        set_ui_locale(pub, "en")
        set_theme(pub, "dark")
        pub.set_viewport_size({"width": 390, "height": 844})
        pub.wait_for_timeout(400)
        ov = check_overflow(pub, "public-home-en-390")
        if ov:
            failures.append(ov)
        pub.screenshot(path=f"{args.out_dir}/public-home-en-dark-390.png", full_page=False)

        # 7-8: Daily ordered tabs (assert Gym & Bookings appear first)
        desk_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        desk = desk_ctx.new_page()
        desk.goto(f"{args.base_url}/daily", wait_until="networkidle")
        dl = api_json(desk, "POST", "/api/auth/login", body={"password": args.desk_password, "workspace": "desk"}, headers={"X-CHTH-Surface": "desk"})
        assert dl["ok"], f"desk login failed: {dl}"
        desk.goto(f"{args.base_url}/daily", wait_until="networkidle")
        desk.wait_for_timeout(700)
        nav_labels = desk.evaluate("Array.from(document.querySelectorAll('.ws-side-nav button, nav button')).map(b => (b.innerText || '').trim()).filter(Boolean)")
        print("Daily nav labels:", nav_labels[:6])
        assert len(nav_labels) >= 2 and ("باشگاه" in nav_labels[0] or "Gym" in nav_labels[0]), f"expected Gym first in Daily nav, got {nav_labels[:4]}"
        assert ("رزرو" in nav_labels[1] or "نوبت" in nav_labels[1] or "Book" in nav_labels[1]), f"expected Bookings second in Daily nav, got {nav_labels[:4]}"

        set_ui_locale(desk, "fa")
        set_theme(desk, "dark")
        desk.screenshot(path=f"{args.out_dir}/daily-order-fa-dark-1440.png", full_page=False)
        failures.extend(check_contrast(desk, "daily-fa-dark", [".ws-side-nav button", ".chth-btn--primary"]))

        set_ui_locale(desk, "en")
        set_theme(desk, "light")
        desk.set_viewport_size({"width": 390, "height": 844})
        desk.wait_for_timeout(400)
        ov = check_overflow(desk, "daily-order-en-390")
        if ov:
            failures.append(ov)
        desk.screenshot(path=f"{args.out_dir}/daily-order-en-light-390.png", full_page=False)

        browser.close()

    if failures:
        print("FAILURES:")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    print("OK: All module composer E2E, DOM order, contrast, and overflow assertions passed.")


if __name__ == "__main__":
    main()
