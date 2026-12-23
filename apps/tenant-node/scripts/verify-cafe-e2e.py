#!/usr/bin/env python3
"""End-to-end fresh-tenant cafe walkthrough, WCAG AA contrast check, and screenshot capture."""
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
    return (
        fg[0] * a + bg[0] * (1 - a),
        fg[1] * a + bg[1] * (1 - a),
        fg[2] * a + bg[2] * (1 - a),
        1.0,
    )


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


def apply_theme_lang(page, theme: str, lang: str):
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
    page.wait_for_timeout(350)


def check_sf_contrast(page, label: str, min_ratio: float = 4.5):
    samples = page.evaluate(
        """() => {
            const parseRgba = (s) => {
                const m = (s || '').match(/rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,\\s/]+([\\d.]+))?\\s*\\)/);
                if (!m) return null;
                return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), m[4] !== undefined ? parseFloat(m[4]) : 1];
            };
            const blend = (fg, bg) => {
                const a = fg[3];
                return [
                    fg[0] * a + bg[0] * (1 - a),
                    fg[1] * a + bg[1] * (1 - a),
                    fg[2] * a + bg[2] * (1 - a),
                    1,
                ];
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
                for (let i = layers.length - 1; i >= 0; i--) {
                    base = blend(layers[i], base);
                }
                return `rgb(${Math.round(base[0])}, ${Math.round(base[1])}, ${Math.round(base[2])})`;
            };
            const selectors = [
                '.sf-hero h1',
                '.sf-tagline',
                '.sf-shout',
                '.sf-open-pill.is-open',
                '.sf-rail-chip',
                '.sf-rail-chip[aria-pressed="true"]',
                '.sf-card-title',
                '.sf-card-desc',
                '.sf-price',
                '.sf-add-btn',
                '.sf-cart-bar-btn',
                '.sf-pill-btn',
                '.sf-pill-btn--primary',
                '.sf-promo-badge',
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
    return failures, list(samples.keys())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:3001")
    ap.add_argument("--out-dir", default="docs/screenshots/cafe")
    ap.add_argument("--admin-password", default="admin-password-1234")
    ap.add_argument("--desk-password", default="desk-password-1234")
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    failures = []
    notes = []

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 1. Fresh-tenant setup & Admin seeding
        admin_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        admin_page = admin_ctx.new_page()
        admin_page.goto(f"{args.base_url}/admin", wait_until="networkidle")

        me = api_json(admin_page, "GET", "/api/auth/session", headers={"X-CHTH-Surface": "admin"})
        assert me["ok"] and me["json"] is not None, f"/api/auth/session failed: {me}"
        if me["json"].get("setupRequired"):
            setup = api_json(
                admin_page,
                "POST",
                "/api/auth/setup",
                body={
                    "businessName": "کافه نمونه",
                    "adminPassword": args.admin_password,
                    "deskPassword": args.desk_password,
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert setup["ok"], f"/api/auth/setup failed: {setup}"
            notes.append("First-run setup completed for کافه نمونه")
        else:
            login = api_json(
                admin_page,
                "POST",
                "/api/auth/login",
                body={"password": args.admin_password, "workspace": "admin"},
                headers={"X-CHTH-Surface": "admin"},
            )
            assert login["ok"], f"Admin login failed: {login}"
            notes.append("Signed in to existing Admin session")

        # Save settings & verify reload persistence
        save_settings = api_json(
            admin_page,
            "PUT",
            "/api/settings",
            body={
                "business_name": "کافه نمونه",
                "tagline": "قهوه تخصصی، نان تازه و حال خوب هر روز",
                "shout_out": "پیشنهاد امروز: لاته جو دوسر با تخفیف ۱۵٪",
                "currency": "IRT",
                "contact_phone": "021-88001122",
                "address": "تهران، خیابان کریمخان، پلاک ۱۲",
            },
            headers={"X-CHTH-Surface": "admin"},
        )
        assert save_settings["ok"], f"PUT /api/settings failed: {save_settings}"

        reloaded_settings = api_json(admin_page, "GET", "/api/settings", headers={"X-CHTH-Surface": "admin"})
        assert reloaded_settings["ok"], f"GET /api/settings failed: {reloaded_settings}"
        sdata = reloaded_settings["json"].get("data") or {}
        assert sdata.get("business_name") == "کافه نمونه", f"Settings business_name did not persist: {sdata}"
        assert sdata.get("shout_out") == "پیشنهاد امروز: لاته جو دوسر با تخفیف ۱۵٪", f"Settings shout_out did not persist: {sdata}"
        assert sdata.get("currency") == "IRT", f"Settings currency did not persist: {sdata}"
        notes.append("Admin settings saved & reloaded (currency=IRT, shout_out persisted)")

        # Save opening hours open 24h for deterministic "Open now" badge verification
        hours_payload = [
            {"weekday": d, "open_time": "00:00", "close_time": "23:59", "is_closed": False}
            for d in range(7)
        ]
        branding_res = api_json(
            admin_page,
            "PUT",
            "/api/branding",
            body={
                "about_fa": "کافه نمونه فضایی گرم و دنج برای قهوه تخصصی و گفتگوهای روزمره است.",
                "about_en": "Sample Cafe is a warm neighborhood space for specialty coffee.",
                "hours": hours_payload,
            },
            headers={"X-CHTH-Surface": "admin"},
        )
        if not branding_res["ok"]:
            notes.append(f"Note: PUT /api/branding returned {branding_res['status']} (non-fatal)")

        # Create cafe category + 2 menu_item items (one with oat-milk variant) AND store category + 1 physical item (idempotent)
        existing_cat = api_json(admin_page, "GET", "/api/catalog", headers={"X-CHTH-Surface": "admin"})
        existing_cat_ids = {c.get("id") for c in (existing_cat["json"] or {}).get("categories", [])}
        existing_item_ids = {i.get("id") for i in (existing_cat["json"] or {}).get("items", [])}

        if "cat_brew_demo" not in existing_cat_ids:
            cafe_cat = api_json(
                admin_page,
                "POST",
                "/api/catalog/categories",
                body={"id": "cat_brew_demo", "name": "قهوه‌های دمی", "slug": "brewed-coffee", "icon": "Coffee", "display_order": 1},
                headers={"X-CHTH-Surface": "admin"},
            )
            assert cafe_cat["ok"], f"Cafe category failed: {cafe_cat}"

        if "cat_pastry_demo" not in existing_cat_ids:
            pastry_cat = api_json(
                admin_page,
                "POST",
                "/api/catalog/categories",
                body={"id": "cat_pastry_demo", "name": "نان و شیرینی", "slug": "pastry", "icon": "Croissant", "display_order": 2},
                headers={"X-CHTH-Surface": "admin"},
            )
            assert pastry_cat["ok"], f"Pastry category failed: {pastry_cat}"

        if "cat_store_demo" not in existing_cat_ids:
            store_cat = api_json(
                admin_page,
                "POST",
                "/api/catalog/categories",
                body={"id": "cat_store_demo", "name": "اکسسوری", "slug": "accessories", "icon": "ShoppingBag", "display_order": 3},
                headers={"X-CHTH-Surface": "admin"},
            )
            assert store_cat["ok"], f"Store category failed: {store_cat}"

        if "itm_latte_demo" not in existing_item_ids:
            item1 = api_json(
                admin_page,
                "POST",
                "/api/catalog/items",
                body={
                    "id": "itm_latte_demo",
                    "category_id": "cat_brew_demo",
                    "item_type": "menu_item",
                    "name": "لاته کارامل",
                    "description": "اسپرسوی دابل با شیر بخار‌داده و سس کارامل خانگی",
                    "base_price": 120000,
                    "badge": "پرفروش",
                    "display_order": 1,
                    "variants": [
                        {"group_name": "شیر", "name": "شیر جو دوسر", "price_modifier": 25000},
                        {"group_name": "سایز", "name": "بزرگ", "price_modifier": 20000},
                    ],
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert item1["ok"], f"Item 1 failed: {item1}"

        if "itm_v60_demo" not in existing_item_ids:
            item2 = api_json(
                admin_page,
                "POST",
                "/api/catalog/items",
                body={
                    "id": "itm_v60_demo",
                    "category_id": "cat_brew_demo",
                    "item_type": "menu_item",
                    "name": "قهوه دمی V60",
                    "description": "دانه اتیوپی با نت‌های گل و مرکبات",
                    "base_price": 135000,
                    "display_order": 2,
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert item2["ok"], f"Item 2 failed: {item2}"

        if "itm_croissant_demo" not in existing_item_ids:
            item3 = api_json(
                admin_page,
                "POST",
                "/api/catalog/items",
                body={
                    "id": "itm_croissant_demo",
                    "category_id": "cat_pastry_demo",
                    "item_type": "menu_item",
                    "name": "کروسان کره",
                    "description": "تازه پخته شده با کره فرانسوی و لایه‌های ترد",
                    "base_price": 95000,
                    "badge": "تازه",
                    "display_order": 3,
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert item3["ok"], f"Item 3 failed: {item3}"

        if "itm_tumbler_demo" not in existing_item_ids:
            store_item = api_json(
                admin_page,
                "POST",
                "/api/catalog/items",
                body={
                    "id": "itm_tumbler_demo",
                    "category_id": "cat_store_demo",
                    "item_type": "physical",
                    "name": "ماگ مسافرتی",
                    "description": "ماگ استیل دوجداره فروشگاه",
                    "base_price": 450000,
                    "track_inventory": True,
                    "stock_qty": 10,
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert store_item["ok"], f"Store item failed: {store_item}"

        existing_promos = api_json(admin_page, "GET", "/api/promotions", headers={"X-CHTH-Surface": "admin"})
        if not ((existing_promos["json"] or {}).get("data") or []):
            promo = api_json(
                admin_page,
                "POST",
                "/api/promotions",
                body={
                    "name": "تخفیف صبحانه",
                    "kind": "percent",
                    "value": 15,
                    "applies_to": "all",
                    "is_active": True,
                },
                headers={"X-CHTH-Surface": "admin"},
            )
            assert promo["ok"], f"Promo failed: {promo}"
        notes.append("Seeded cafe categories/items (with variants), store category/physical item, and active promotion")

        # 2. Public storefront checks: category isolation, currency, Persian digits, E2E ordering + tracking
        pub_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        pub_page = pub_ctx.new_page()
        pub_page.goto(f"{args.base_url}/", wait_until="networkidle")
        apply_theme_lang(pub_page, "light", "fa")
        home_text = pub_page.locator("body").inner_text()
        if "کافه نمونه" not in home_text:
            failures.append("Public home / did not display cafe name کافه نمونه")
        if "USD" in home_text or "IRR" in home_text:
            failures.append("Public home / leaked USD or IRR")

        # Open /menu
        pub_page.goto(f"{args.base_url}/menu", wait_until="networkidle")
        apply_theme_lang(pub_page, "light", "fa")
        pub_page.wait_for_selector(".sf-card", timeout=10000)
        menu_text = pub_page.locator("body").inner_text()
        rail_text = pub_page.locator(".sf-rail").inner_text()

        if "قهوه‌های دمی" not in rail_text:
            failures.append(f"/menu category rail missing cafe category قهوه‌های دمی (got: {rail_text})")
        if "اکسسوری" in rail_text or "ماگ مسافرتی" in menu_text:
            failures.append("/menu leaked store category اکسسوری or physical item ماگ مسافرتی")
        else:
            notes.append("/menu category rail strictly lists cafe menu categories (excluded اکسسوری)")

        if "تومان" not in menu_text:
            failures.append("/menu did not display تومان prices")
        if "USD" in menu_text or "IRR" in menu_text:
            failures.append("/menu leaked USD or IRR")
        if not re.search(r"[۰-۹]", menu_text):
            failures.append("/menu missing Persian digits in fa locale")
        notes.append("/menu prices use تومان with Persian digits and zero USD/IRR leaks")

        # Open ItemDetailSheet, pick variant "شیر جو دوسر", add to cart
        pub_page.locator(".sf-card").filter(has_text="لاته کارامل").first.locator(".sf-card-title").click()
        pub_page.wait_for_selector(".sf-sheet", timeout=5000)
        pub_page.locator(".sf-option-pill").filter(has_text="شیر جو دوسر").click()
        pub_page.locator('[role="dialog"] .chth-btn--primary').click()
        pub_page.wait_for_selector(".sf-cart-bar-btn", timeout=5000)
        cart_bar_text = pub_page.locator(".sf-cart-bar-btn").inner_text()
        notes.append(f"ItemDetailSheet + variant selection added to cart (StickyCartBar: {cart_bar_text.replace(chr(10), ' ')})")

        # Screenshot sweep across 8 combinations (with item in cart so StickyCartBar is also checked!)
        for lang in ("fa", "en"):
            # Switch React LocaleContext via the real header toggle button
            if lang == "en":
                toggle = pub_page.locator(".sf-controls button").filter(has_text="EN")
                if toggle.count() > 0:
                    toggle.first.click()
                    pub_page.wait_for_timeout(300)
                en_text = pub_page.locator(".sf-rail").inner_text()
                if "All" not in en_text:
                    failures.append(f"EN locale toggle did not translate category rail 'All' (got: {en_text})")
            else:
                toggle = pub_page.locator(".sf-controls button").filter(has_text="فا")
                if toggle.count() > 0:
                    toggle.first.click()
                    pub_page.wait_for_timeout(300)

            for theme in ("light", "dark"):
                for vp_name, vp in (("desktop", {"width": 1440, "height": 900}), ("mobile", {"width": 390, "height": 844})):
                    pub_page.set_viewport_size(vp)
                    apply_theme_lang(pub_page, theme, lang)
                    pub_page.wait_for_timeout(300)

                    # Run overflow and contrast checks at the real viewport size scrolled to top
                    pub_page.evaluate("window.scrollTo(0, 0)")
                    pub_page.wait_for_timeout(150)

                    # Check horizontal overflow on mobile
                    if vp["width"] == 390:
                        ov = pub_page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
                        if ov:
                            sw = pub_page.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
                            failures.append(f"Horizontal overflow at cafe/{lang}/{theme}/mobile: {sw}")

                    # Check WCAG AA contrast
                    c_fails, c_checked = check_sf_contrast(pub_page, f"cafe/{lang}/{theme}/{vp_name}")
                    failures.extend(c_fails)

                    # Temporarily expand viewport height so sticky rail & cart bar sit without overlapping cards
                    full_h = pub_page.evaluate("Math.max(document.documentElement.scrollHeight, window.innerHeight)")
                    pub_page.set_viewport_size({"width": vp["width"], "height": int(full_h)})
                    pub_page.evaluate("window.scrollTo(0, 0)")
                    pub_page.wait_for_timeout(150)
                    out_path = os.path.join(args.out_dir, f"cafe-{lang}-{theme}-{vp_name}.png")
                    pub_page.screenshot(path=out_path, full_page=True)
                    pub_page.set_viewport_size(vp)
                    print(f"CAPTURED {out_path} (checked {len(c_checked)} selectors, {len(c_fails)} contrast fails)")

        # Switch back to FA before checkout test
        fa_toggle = pub_page.locator(".sf-controls button").filter(has_text="فا")
        if fa_toggle.count() > 0:
            fa_toggle.first.click()
            pub_page.wait_for_timeout(300)

        # Complete CheckoutSheet order -> /menu/track/:code
        pub_page.set_viewport_size({"width": 1440, "height": 900})
        apply_theme_lang(pub_page, "light", "fa")
        pub_page.locator(".sf-cart-bar-btn").click()
        pub_page.wait_for_selector(".sf-sheet form", timeout=5000)
        pub_page.locator(".sf-sheet form input[type='text'], .sf-sheet form input:not([type])").first.fill("مهمان نمونه")
        pub_page.locator(".sf-sheet form button[type='submit']").click()
        pub_page.wait_for_url(re.compile(r"/menu/track/"), timeout=10000)
        pub_page.wait_for_timeout(600)
        track_url = pub_page.url
        track_text = pub_page.locator("body").inner_text()
        if "تومان" not in track_text and "ثبت شده" not in track_text:
            failures.append(f"Tracking view did not render expected steps/total at {track_url}")
        notes.append(f"Public checkout redirected to tracking: {track_url}")

        # Verify branding pages render inside .sf without error
        for bpath in ("/about", "/contact"):
            pub_page.goto(f"{args.base_url}{bpath}", wait_until="networkidle")
            apply_theme_lang(pub_page, "light", "fa")
            if pub_page.locator(".sf").count() == 0:
                failures.append(f"Branding page {bpath} missing .sf shell")
        notes.append("Branding pages /about and /contact rendered cleanly inside StorefrontShell (.sf)")
        pub_ctx.close()

        # 3. Daily surface: verify public order in Orders & KDS, bump KDS ticket, create POS order, verify receipt
        desk_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        desk_page = desk_ctx.new_page()
        desk_page.goto(f"{args.base_url}/daily", wait_until="networkidle")
        desk_login = api_json(
            desk_page,
            "POST",
            "/api/auth/login",
            body={"password": args.desk_password, "workspace": "desk"},
            headers={"X-CHTH-Surface": "desk"},
        )
        assert desk_login["ok"], f"Desk login failed: {desk_login}"

        orders_res = api_json(desk_page, "GET", "/api/orders", headers={"X-CHTH-Surface": "desk"})
        assert orders_res["ok"], f"GET /api/orders failed: {orders_res}"
        all_orders = orders_res["json"].get("orders") or []
        if not all_orders:
            failures.append("Daily GET /api/orders returned no orders after public checkout")
        else:
            notes.append(f"Daily Orders shows {len(all_orders)} order(s) including public checkout")

        kds_res = api_json(desk_page, "GET", "/api/modules/cafe/kds?station=all", headers={"X-CHTH-Surface": "desk"})
        assert kds_res["ok"], f"GET /api/modules/cafe/kds failed: {kds_res}"
        tickets = kds_res["json"].get("data") or []
        if not tickets:
            failures.append("Cafe KDS has no ticket after public checkout")
        else:
            tid = tickets[0]["id"]
            for next_st in ("preparing", "ready", "bumped"):
                st_res = api_json(
                    desk_page,
                    "PUT",
                    f"/api/modules/cafe/kds/{tid}/status",
                    body={"status": next_st},
                    headers={"X-CHTH-Surface": "desk"},
                )
                if not st_res["ok"]:
                    failures.append(f"KDS transition to {next_st} failed: {st_res}")
                    break
            notes.append(f"Cafe KDS ticket {tid} transitioned queued -> preparing -> ready -> bumped")

        # Create Quick POS order & verify thermal receipt HTML
        pos_order = api_json(
            desk_page,
            "POST",
            "/api/orders",
            body={
                "customer_name": "مشتری حضوری",
                "order_type": "pos_sale",
                "payment_method": "cash",
                "items": [{"catalog_item_id": "itm_croissant_demo", "quantity": 1}],
            },
            headers={"X-CHTH-Surface": "desk"},
        )
        assert pos_order["ok"], f"Daily POS POST /api/orders failed: {pos_order}"
        pos_oid = (pos_order["json"].get("data") or {}).get("id")
        assert pos_oid, f"Missing order id in POS response: {pos_order}"

        st_upd = api_json(
            desk_page,
            "PUT",
            f"/api/orders/{pos_oid}/status",
            body={"status": "fulfilled"},
            headers={"X-CHTH-Surface": "desk"},
        )
        if not st_upd["ok"]:
            failures.append(f"Order status update failed: {st_upd}")

        receipt_res = desk_page.evaluate(
            """async (oid) => {
                const res = await fetch(`/api/orders/${encodeURIComponent(oid)}/receipt`, {
                    credentials: 'include',
                    headers: { 'X-CHTH-Surface': 'desk' },
                });
                return { ok: res.ok, status: res.status, html: await res.text() };
            }""",
            pos_oid,
        )
        if not receipt_res["ok"]:
            failures.append(f"GET /api/orders/{pos_oid}/receipt failed: {receipt_res['status']}")
        elif "تومان" not in receipt_res["html"] or "کافه نمونه" not in receipt_res["html"]:
            failures.append("Thermal receipt HTML missing تومان or کافه نمونه")
        else:
            notes.append(f"Daily POS order {pos_oid} fulfilled & thermal receipt verified (200 HTML, تومان, کافه نمونه)")
        desk_ctx.close()

        # 4. Admin Accounting: verify balanced journal lines (debit === credit > 0)
        journal_res = api_json(admin_page, "GET", "/api/accounting/journal", headers={"X-CHTH-Surface": "admin"})
        assert journal_res["ok"], f"GET /api/accounting/journal failed: {journal_res}"
        jlines = journal_res["json"].get("lines") or []
        total_debit = sum(int(l.get("debit_cents") or 0) for l in jlines)
        total_credit = sum(int(l.get("credit_cents") or 0) for l in jlines)
        if total_debit <= 0 or total_debit != total_credit:
            failures.append(f"Ledger unbalanced: debit={total_debit}, credit={total_credit}")
        else:
            notes.append(f"Admin ledger balanced: debit={total_debit} == credit={total_credit} across {len(jlines)} lines")

        admin_ctx.close()
        browser.close()

    print("\nE2E NOTES:")
    for n in notes:
        print("  ✓", n)

    if failures:
        print("\nFAILURES:", file=sys.stderr)
        for f in failures:
            print("  ✗", f, file=sys.stderr)
        sys.exit(1)
    print("\nAll cafe E2E, category isolation, currency, overflow, and WCAG AA contrast checks PASSED.")


if __name__ == "__main__":
    main()
