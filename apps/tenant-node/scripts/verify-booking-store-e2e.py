#!/usr/bin/env python3
"""E2E verification and screenshot capture for /book, /store, Daily Bookings, and Daily Fulfillment."""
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:3001")
    ap.add_argument("--out-dir", default="docs/screenshots/booking-store-vertical")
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
            s = api_json(page, "POST", "/api/auth/setup", body={"businessName": "مجموعه نمونه", "adminPassword": args.admin_password, "deskPassword": args.desk_password}, headers={"X-CHTH-Surface": "admin"})
            assert s["ok"], f"setup failed: {s}"
        else:
            l = api_json(page, "POST", "/api/auth/login", body={"password": args.admin_password, "workspace": "admin"}, headers={"X-CHTH-Surface": "admin"})
            assert l["ok"], f"login failed: {l}"

        api_json(page, "PUT", "/api/settings", body={"business_name": "مجموعه نمونه", "currency": "IRT", "enabled_modules_json": '["cafe","gym","service","store"]'}, headers={"X-CHTH-Surface": "admin"})

        # Seed categories
        cats = api_json(page, "GET", "/api/catalog/categories", headers={"X-CHTH-Surface": "admin"})
        cat_rows = (cats["json"] or {}).get("data", []) if cats["ok"] else []
        if not cat_rows:
            c1 = api_json(page, "POST", "/api/catalog/categories", body={"name": "خدمات سالن"}, headers={"X-CHTH-Surface": "admin"})
            c2 = api_json(page, "POST", "/api/catalog/categories", body={"name": "دانه قهوه"}, headers={"X-CHTH-Surface": "admin"})
            svc_cat_id = (c1["json"] or {}).get("id")
            store_cat_id = (c2["json"] or {}).get("id")
        else:
            svc_cat_id = cat_rows[0]["id"]
            store_cat_id = cat_rows[-1]["id"]

        # Seed bookable service + staff + schedule + store product + shipping zone
        items_r = api_json(page, "GET", "/api/catalog/items", headers={"X-CHTH-Surface": "admin"})
        items_list = (items_r["json"] or {}).get("data", []) if items_r["ok"] else []
        svc_id = next((i["id"] for i in items_list if i.get("item_type") == "service"), None)
        prod_id = next((i["id"] for i in items_list if i.get("item_type") == "physical"), None)
        if not svc_id and svc_cat_id:
            r = api_json(page, "POST", "/api/catalog/items", body={"category_id": svc_cat_id, "item_type": "service", "name": "اصلاح و استایل", "description": "مشاوره و استایل کامل", "base_price": 650000, "duration_minutes": 45}, headers={"X-CHTH-Surface": "admin"})
            svc_id = (r["json"] or {}).get("id")
            api_json(page, "POST", "/api/catalog/items", body={"category_id": svc_cat_id, "item_type": "service", "name": "ماساژ ریلکسیشن", "description": "جلسه ۶۰ دقیقه‌ای", "base_price": 1200000, "duration_minutes": 60}, headers={"X-CHTH-Surface": "admin"})
        if not prod_id and store_cat_id:
            r = api_json(page, "POST", "/api/catalog/items", body={"category_id": store_cat_id, "item_type": "physical", "name": "دانه قهوه اتیوپی", "description": "رست متوسط، مناسب دم‌آوری", "base_price": 850000, "track_inventory": True, "stock_qty": 3, "requires_shipping": True}, headers={"X-CHTH-Surface": "admin"})
            prod_id = (r["json"] or {}).get("id")
            api_json(page, "POST", "/api/catalog/items", body={"category_id": store_cat_id, "item_type": "physical", "name": "ماگ سرامیکی دست‌ساز", "description": "ظرفیت ۲۲۰ میلی‌لیتر", "base_price": 420000, "track_inventory": True, "stock_qty": 0, "requires_shipping": True}, headers={"X-CHTH-Surface": "admin"})

        # Seed staff & shipping zone & live store order
        zones = api_json(page, "GET", "/api/modules/store/zones", headers={"X-CHTH-Surface": "admin"})
        zone_list = (zones["json"] or {}).get("data", []) if zones["ok"] else []
        zone_id = zone_list[0]["id"] if zone_list else None
        if not zone_id:
            zr = api_json(page, "POST", "/api/modules/store/zones", body={"name": "ارسال تهران", "flat_rate": 95000, "free_over_subtotal": 1500000}, headers={"X-CHTH-Surface": "admin"})
            zone_id = (zr["json"] or {}).get("id")

        if prod_id:
            orders_r = api_json(page, "GET", "/api/modules/store/orders", headers={"X-CHTH-Surface": "admin"})
            if orders_r["ok"] and not (orders_r["json"] or {}).get("data"):
                api_json(
                    page,
                    "POST",
                    "/api/modules/store/checkout",
                    body={
                        "idempotency_key": "e2e_store_ord_1",
                        "customer_name": "سارا نمونه",
                        "customer_phone": "09121112233",
                        "address": {"city": "تهران", "street": "خیابان ولیعصر", "postal_code": "1234567890"},
                        "zone_id": zone_id,
                        "payment_method": "cod",
                        "items": [{"catalog_item_id": prod_id, "quantity": 1}],
                    },
                    headers={"X-CHTH-Surface": "public"},
                )

        # Public /book screenshots
        pub_ctx = browser.new_context(viewport={"width": 390, "height": 844}, locale="fa-IR")
        pub_page = pub_ctx.new_page()
        pub_page.goto(f"{args.base_url}/book", wait_until="networkidle")
        set_theme(pub_page, "light")
        set_ui_locale(pub_page, "fa")
        pub_page.wait_for_timeout(450)
        body_txt = pub_page.evaluate("document.body.innerText")
        if re.search(r"\b(IRR|USD)\b", body_txt):
            failures.append("/book fa contains raw IRR or USD")
        pub_page.screenshot(path=f"{args.out_dir}/book-fa-light-390.png", full_page=True)
        ov = pub_page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if ov > 2:
            failures.append(f"book-fa-light-390 overflow: {ov}px")
        failures += check_contrast(pub_page, "book-fa-light", [".sf-hero h1", ".bk-service-title", ".bk-service-price"])

        set_theme(pub_page, "dark")
        pub_page.screenshot(path=f"{args.out_dir}/book-fa-dark-390.png", full_page=True)
        failures += check_contrast(pub_page, "book-fa-dark", [".sf-hero h1", ".bk-service-title", ".bk-service-price"])

        pub_page.set_viewport_size({"width": 1440, "height": 900})
        set_theme(pub_page, "light")
        set_ui_locale(pub_page, "en")
        pub_page.wait_for_timeout(400)
        pub_page.screenshot(path=f"{args.out_dir}/book-en-light-1440.png", full_page=True)

        # Public /store screenshots
        pub_page.set_viewport_size({"width": 390, "height": 844})
        pub_page.goto(f"{args.base_url}/store", wait_until="networkidle")
        set_theme(pub_page, "light")
        set_ui_locale(pub_page, "fa")
        pub_page.wait_for_timeout(500)
        st_txt = pub_page.evaluate("document.body.innerText")
        if re.search(r"\b(IRR|USD)\b", st_txt):
            failures.append("/store fa contains raw IRR or USD")
        pub_page.screenshot(path=f"{args.out_dir}/store-fa-light-390.png", full_page=True)
        ov = pub_page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if ov > 2:
            failures.append(f"store-fa-light-390 overflow: {ov}px")
        failures += check_contrast(pub_page, "store-fa-light", [".sf-hero h1", ".st-card-title", ".st-price", ".st-card-foot .chth-btn--primary"])

        set_theme(pub_page, "dark")
        pub_page.screenshot(path=f"{args.out_dir}/store-fa-dark-390.png", full_page=True)
        failures += check_contrast(pub_page, "store-fa-dark", [".sf-hero h1", ".st-card-title", ".st-price"])

        pub_page.set_viewport_size({"width": 1440, "height": 900})
        set_theme(pub_page, "light")
        set_ui_locale(pub_page, "en")
        pub_page.wait_for_timeout(450)
        pub_page.screenshot(path=f"{args.out_dir}/store-en-light-1440.png", full_page=True)

        # Daily Bookings & Daily Fulfillment screenshots
        desk_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        dpage = desk_ctx.new_page()
        dpage.goto(f"{args.base_url}/daily", wait_until="networkidle")
        dl = api_json(dpage, "POST", "/api/auth/login", body={"password": args.desk_password, "workspace": "desk"}, headers={"X-CHTH-Surface": "desk"})
        assert dl["ok"], f"desk login failed: {dl}"
        dpage.goto(f"{args.base_url}/daily", wait_until="networkidle")
        set_theme(dpage, "dark")
        set_ui_locale(dpage, "en")
        dpage.wait_for_timeout(400)
        dpage.locator("button:has-text('Bookings')").first.click()
        dpage.wait_for_timeout(500)
        dpage.screenshot(path=f"{args.out_dir}/book-desk-en-dark-1440.png", full_page=True)

        dpage.locator("button:has-text('Fulfillment')").first.click()
        dpage.wait_for_timeout(500)
        dpage.screenshot(path=f"{args.out_dir}/store-desk-en-dark-1440.png", full_page=True)

        browser.close()

    if failures:
        print("FAILURES:")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    print(f"OK: booking & store E2E verification passed, 8 screenshots written to {args.out_dir}")


if __name__ == "__main__":
    main()
