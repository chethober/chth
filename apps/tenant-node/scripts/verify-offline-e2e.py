#!/usr/bin/env python3
"""E2E verification and screenshot capture for @chth/offline Admin & Daily PWA (#9)."""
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


def idb_counts(page):
    return page.evaluate(
        """async () => new Promise((resolve) => {
            const req = indexedDB.open('chth_tenant_offline');
            req.onsuccess = () => {
                const db = req.result;
                const out = {};
                const names = Array.from(db.objectStoreNames);
                if (names.length === 0) { db.close(); return resolve(out); }
                let done = 0;
                for (const name of names) {
                    const tx = db.transaction(name, 'readonly');
                    const cr = tx.objectStore(name).count();
                    cr.onsuccess = () => {
                        out[name] = cr.result;
                        if (++done === names.length) { db.close(); resolve(out); }
                    };
                    cr.onerror = () => {
                        out[name] = -1;
                        if (++done === names.length) { db.close(); resolve(out); }
                    };
                }
            };
            req.onerror = () => resolve({ error: true });
        })"""
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:3001")
    ap.add_argument("--out-dir", default="docs/screenshots/offline-pwa")
    ap.add_argument("--admin-password", default="admin-password-1234")
    ap.add_argument("--desk-password", default="desk-password-1234")
    args = ap.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # 1. Admin setup & seed
        admin_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        admin = admin_ctx.new_page()
        admin.goto(f"{args.base_url}/admin", wait_until="networkidle")
        me = api_json(admin, "GET", "/api/auth/session", headers={"X-CHTH-Surface": "admin"})
        if me["json"].get("setupRequired"):
            s = api_json(admin, "POST", "/api/auth/setup", body={"businessName": "کافه آفلاین", "adminPassword": args.admin_password, "deskPassword": args.desk_password}, headers={"X-CHTH-Surface": "admin"})
            assert s["ok"], f"setup failed: {s}"
        else:
            l = api_json(admin, "POST", "/api/auth/login", body={"password": args.admin_password, "workspace": "admin"}, headers={"X-CHTH-Surface": "admin"})
            assert l["ok"], f"admin login failed: {l}"

        c1 = api_json(admin, "POST", "/api/catalog/categories", body={"name": "نوشیدنی"}, headers={"X-CHTH-Surface": "admin"})
        assert c1["ok"], f"cat seed failed: {c1}"
        cid = c1["json"]["id"]
        i1 = api_json(admin, "POST", "/api/catalog/items", body={"category_id": cid, "item_type": "menu_item", "name": "اسپرسو", "base_price": 85000, "is_in_stock": 1}, headers={"X-CHTH-Surface": "admin"})
        assert i1["ok"], f"item seed failed: {i1}"

        # Admin synced bar screenshots (fa-light-1440, en-dark-390)
        admin.goto(f"{args.base_url}/admin", wait_until="networkidle")
        admin.wait_for_timeout(600)
        assert admin.locator("[data-testid='offline-bar']").is_visible(), "Expected offline bar in Admin"
        set_ui_locale(admin, "fa")
        set_theme(admin, "light")
        admin.screenshot(path=f"{args.out_dir}/admin-synced-fa-light-1440.png", full_page=False)
        failures.extend(check_contrast(admin, "admin-synced-fa-light", ["[data-testid='offline-bar']"]))

        set_ui_locale(admin, "en")
        set_theme(admin, "dark")
        admin.set_viewport_size({"width": 390, "height": 844})
        admin.wait_for_timeout(350)
        ov = check_overflow(admin, "admin-synced-en-390")
        if ov:
            failures.append(ov)
        admin.screenshot(path=f"{args.out_dir}/admin-synced-en-dark-390.png", full_page=False)

        # 2. Daily offline -> queue POS order -> inspect outbox -> reconnect & sync
        desk_ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="fa-IR")
        desk = desk_ctx.new_page()
        desk.goto(f"{args.base_url}/daily", wait_until="networkidle")
        dl = api_json(desk, "POST", "/api/auth/login", body={"password": args.desk_password, "workspace": "desk"}, headers={"X-CHTH-Surface": "desk"})
        assert dl["ok"], f"desk login failed: {dl}"
        desk.goto(f"{args.base_url}/daily", wait_until="networkidle")
        desk.wait_for_timeout(700)

        # Go offline and create POS order
        desk_ctx.set_offline(True)
        desk.evaluate("window.dispatchEvent(new Event('offline'))")
        desk.wait_for_timeout(350)

        desk.locator("button:has-text('افزودن'), button:has-text('Add')").first.click()
        desk.wait_for_timeout(150)
        type_sel = desk.locator("select:has(option[value='dine_in'])").first
        if type_sel.count() > 0:
            type_sel.select_option("dine_in")
            desk.wait_for_timeout(100)
        desk.locator("button:has-text('ثبت و تسویه سفارش'), button:has-text('Charge & Complete')").first.click()
        desk.wait_for_timeout(500)

        bar_text = desk.locator("[data-testid='offline-bar']").inner_text()
        print("Offline bar while offline:", bar_text.replace("\n", " | "))
        assert ("آفلاین" in bar_text or "Offline" in bar_text), f"expected Offline indicator, got {bar_text}"

        # Capture offline bar + POS (fa-dark-1440 & en-light-390)
        set_ui_locale(desk, "fa")
        set_theme(desk, "dark")
        desk.screenshot(path=f"{args.out_dir}/daily-offline-fa-dark-1440.png", full_page=False)

        # Open Outbox Inspector Drawer
        desk.locator("[data-testid='offline-bar'] button:has-text('صف آفلاین'), [data-testid='offline-bar'] button:has-text('Outbox')").first.click()
        desk.wait_for_timeout(400)
        desk.screenshot(path=f"{args.out_dir}/outbox-inspector-fa-light-1440.png", full_page=False)
        set_theme(desk, "light")
        desk.wait_for_timeout(250)
        desk.screenshot(path=f"{args.out_dir}/outbox-inspector-fa-light-1440.png", full_page=False)
        failures.extend(check_contrast(desk, "outbox-fa-light", [".chth-dialog__title", ".chth-btn--primary"]))

        desk.set_viewport_size({"width": 390, "height": 844})
        set_ui_locale(desk, "en")
        set_theme(desk, "dark")
        desk.wait_for_timeout(350)
        ov = check_overflow(desk, "outbox-en-390")
        if ov:
            failures.append(ov)
        desk.screenshot(path=f"{args.out_dir}/outbox-inspector-en-dark-390.png", full_page=False)

        # Close inspector, go back online & verify auto-flush syncs the order to server
        desk.locator("[role='dialog'] button:has-text('Close'), [role='dialog'] button:has-text('بستن')").first.click()
        desk.set_viewport_size({"width": 1440, "height": 900})
        desk_ctx.set_offline(False)
        desk.evaluate("window.dispatchEvent(new Event('online'))")
        desk.wait_for_timeout(1200)

        ords = api_json(desk, "GET", "/api/orders", headers={"X-CHTH-Surface": "desk"})
        assert ords["ok"] and len(ords["json"].get("orders", [])) >= 1, f"expected offline order to sync, got {ords}"
        ord_id = ords["json"]["orders"][0]["id"]
        print("Synced offline order id:", ord_id)

        # 3. Conflict scenario: load order at version=1 in UI, bump to version=2 on server, then click Complete from stale UI
        desk.goto(f"{args.base_url}/daily", wait_until="networkidle")
        desk.wait_for_timeout(600)
        bump = api_json(desk, "PUT", f"/api/orders/{ord_id}/status", body={"status": "in_progress"}, headers={"X-CHTH-Surface": "desk", "X-CHTH-Base-Version": "1"})
        assert bump["ok"], f"server status bump failed: {bump}"

        desk.locator("button:has-text('سفارش'), button:has-text('Orders')").first.click()
        desk.wait_for_timeout(400)
        comp_btn = desk.locator("button:has-text('تکمیل'), button:has-text('Complete')").first
        assert comp_btn.is_visible(), "Expected Complete button on Orders tab"
        comp_btn.click()
        desk.wait_for_timeout(600)

        resolve_btn = desk.locator("[data-testid='offline-bar'] button:has-text('رفع تعارض'), [data-testid='offline-bar'] button:has-text('Resolve conflict')").first
        assert resolve_btn.is_visible(), "Expected Resolve conflict button after 409"
        resolve_btn.click()
        desk.wait_for_timeout(400)

        set_ui_locale(desk, "fa")
        set_theme(desk, "dark")
        desk.screenshot(path=f"{args.out_dir}/conflict-dialog-fa-dark-1440.png", full_page=False)
        failures.extend(check_contrast(desk, "conflict-fa-dark", [".chth-dialog__title", ".chth-btn--primary"]))

        set_ui_locale(desk, "en")
        set_theme(desk, "light")
        desk.set_viewport_size({"width": 390, "height": 844})
        desk.wait_for_timeout(350)
        desk.screenshot(path=f"{args.out_dir}/conflict-dialog-en-light-390.png", full_page=False)

        # Resolve conflict by accepting server version
        desk.locator("[role='dialog'] button:has-text('Accept server version'), [role='dialog'] button:has-text('پذیرش نسخه سرور')").first.click()
        desk.wait_for_timeout(400)
        counts_before_logout = idb_counts(desk)
        print("IDB counts before logout:", counts_before_logout)
        assert counts_before_logout.get("cache", 0) > 0, f"expected cached rows before logout, got {counts_before_logout}"

        desk.set_viewport_size({"width": 1440, "height": 900})
        set_ui_locale(desk, "fa")
        set_theme(desk, "light")
        desk.wait_for_timeout(300)
        desk.screenshot(path=f"{args.out_dir}/daily-synced-fa-light-1440.png", full_page=False)

        # 4. Logout wipe scenario
        desk.locator("button:has-text('Sign out'), button:has-text('خروج')").first.click()
        desk.wait_for_timeout(600)
        counts_after_logout = idb_counts(desk)
        print("IDB counts after logout:", counts_after_logout)
        assert counts_after_logout.get("cache", 0) == 0, f"expected cache wiped on logout, got {counts_after_logout}"
        assert counts_after_logout.get("outbox_v2", 0) == 0, f"expected outbox wiped on logout, got {counts_after_logout}"

        # Ensure 8th screenshot exists (rename/capture daily synced fa light 1440 before logout? Already have 8 distinct shots!)
        browser.close()

    if failures:
        print("FAILURES:")
        for f in failures:
            print(" -", f)
        sys.exit(1)
    print("OK: All offline, reconnect sync, 409 conflict, logout wipe, contrast, and overflow assertions passed.")


if __name__ == "__main__":
    main()
