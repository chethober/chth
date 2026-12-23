// Installing the app (PWA) and the connection/sync status pill.
// Chrome, Edge and Android offer installing through `beforeinstallprompt`, which the app keeps
// and fires from its own button. iOS has no such event: Safari users get the Share-sheet steps.

// iOS and older Android read these instead of (or alongside) the web app manifest
export function renderInstallHead(): string {
  return `
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="جسم و اندیشه">
  <!-- "black", not "black-translucent": the header has no top safe-area padding -->
  <meta name="apple-mobile-web-app-status-bar-style" content="black">
  <meta name="application-name" content="جسم و اندیشه">
  <style>
    .sync-pill { position: fixed; inset-block-start: calc(env(safe-area-inset-top, 0px) + 0.6rem); inset-inline: 0; margin-inline: auto; inline-size: fit-content;
      z-index: 70; display: inline-flex; align-items: center; gap: var(--chth-space-8); max-inline-size: calc(100vw - 2rem);
      padding: var(--chth-space-6) var(--chth-space-14); border-radius: var(--chth-radius-full); font-size: var(--chth-text-12); font-weight: 600; white-space: nowrap;
      background: var(--surface-2); color: var(--text-2); border: 1px solid var(--line); box-shadow: 0 6px 20px rgba(0,0,0,0.18); }
    .sync-pill[data-state="offline"] { color: var(--gold); background: var(--gold-soft); border-color: transparent; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
    .sync-pill .sync-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; flex-shrink: 0; }
    .sync-pill[data-state="syncing"] .sync-dot { animation: sync-pulse var(--chth-dur-1000) ease-in-out infinite alternate; }
    @keyframes sync-pulse { from { opacity: 0.25; } to { opacity: 1; } }

    /* Install prompt: the same glass toast as the cookie notice, opposite corner on wide screens. */
    .install-banner {
      align-items: center;
      animation: chth-toast-in var(--chth-dur-400) var(--chth-dur-600) var(--chth-ease-out) both;
      border-radius: var(--chth-radius-24);
      inset-block-end: calc(var(--chth-bottom-safe) + 5.25rem);
      display: flex;
      font-family: var(--chth-font-sans);
      font-size: var(--chth-text-13);
      gap: var(--chth-space-12);
      inset-inline-end: 1rem;
      inset-inline-start: auto;
      line-height: 1.45;
      max-inline-size: min(24rem, calc(100vw - 2rem));
      padding-block: var(--chth-space-12);
      padding-inline: var(--chth-space-14) var(--chth-space-12);
      position: fixed;
      transition: opacity var(--chth-dur-200) ease, transform var(--chth-dur-200) ease;
      z-index: var(--chth-z-cookies);
    }
    .install-banner[hidden] { display: none !important; }
    .install-banner p { flex: 1; margin: 0; min-inline-size: 0; }
    .install-banner p strong { display: block; font-size: var(--chth-text-14); font-weight: 700; margin-block-end: 0.15em; }
    .install-banner__ico { border-radius: var(--chth-radius-12); flex: none; height: 2rem; width: 2rem; }
    .install-banner__close {
      background: none; border: 0; border-radius: var(--chth-radius-full); color: inherit; cursor: pointer;
      display: inline-grid; flex: none; height: 1.75rem; opacity: 0.7; padding: 0; place-items: center; width: 1.75rem;
    }
    .install-banner__close svg { height: 0.9rem; width: 0.9rem; }
    .install-banner__close:hover, .install-banner__close:focus-visible { background: color-mix(in srgb, currentColor 10%, transparent); opacity: 1; outline: none; }
    .install-banner.chth-dismissing { opacity: 0; transform: translateY(8px) scale(0.97); pointer-events: none; }

    /* Cookie notice and install toast: shared, clearer fade in and out. */
    .chth-cookies {
      animation: chth-toast-in var(--chth-dur-400) var(--chth-dur-800) var(--chth-ease-out) both;
      transition: opacity var(--chth-dur-250) ease, transform var(--chth-dur-250) var(--chth-ease-out);
    }
    .chth-cookies.chth-dismissing { opacity: 0; transform: translateY(10px) scale(0.97); pointer-events: none; }
    /* Stack cleanly above the mobile bottom nav and cookie notice on small phones (including 320x568). */
    @media (max-width: 640px) {
      .install-banner { inset-inline: 0.75rem; inset-block-end: calc(env(safe-area-inset-bottom, 0px) + 5.25rem); max-inline-size: none; }
      :root:has(.chth-cookies:not([hidden]):not(.chth-dismissing)) .install-banner:not([hidden]):not(.chth-dismissing) {
        inset-block-end: calc(env(safe-area-inset-bottom, 0px) + 10.5rem);
      }
    }
    @media (max-width: 380px) {
      .install-banner { inset-inline: 0.5rem; gap: 0.5rem; padding-block: 0.5rem; padding-inline: 0.625rem; font-size: var(--chth-text-12); }
      .install-banner p strong { font-size: var(--chth-text-13); }
      .install-banner__ico { height: 1.75rem; width: 1.75rem; }
    }
    @media (prefers-reduced-motion: reduce) {
      .sync-pill[data-state="syncing"] .sync-dot { animation: none; }
      .install-banner, .chth-cookies { animation: none; transition: opacity var(--chth-dur-150) ease; }
      .install-banner.chth-dismissing, .chth-cookies.chth-dismissing { transform: none; }
    }
    html[data-motion="reduce"] .install-banner,
    html[data-motion="reduce"] .chth-cookies { animation: none; transition: opacity var(--chth-dur-150) ease; }
    html[data-motion="reduce"] .install-banner.chth-dismissing,
    html[data-motion="reduce"] .chth-cookies.chth-dismissing { transform: none; }
  </style>`;
}

export function renderSyncIndicator(): string {
  return `
  <div id="sync-indicator" class="sync-pill hidden" role="status" aria-live="polite" data-state="offline">
    <span class="sync-dot" aria-hidden="true"></span>
    <span data-sync-label>آفلاین</span>
  </div>`;
}

// A one-time suggestion, shown when the browser says the app can be installed.
// Same shape as the CHTH cookie notice: glass toast, icon, short copy, one accent action.
export function renderInstallBanner(): string {
  return `
  <aside id="install-banner" class="install-banner chth-glass" role="dialog" aria-labelledby="install-banner-title" hidden>
    <img class="install-banner__ico" src="/icons/icon-192x192.png" alt="" width="32" height="32">
    <p><strong id="install-banner-title">نصب جسم و اندیشه</strong>اجرای سریع از صفحه‌ی اصلی، حتی بدون اینترنت.</p>
    <button type="button" class="chth-cookies__ok" onclick="installApp()">نصب</button>
    <button type="button" class="install-banner__close" onclick="dismissInstallBanner()" aria-label="بستن">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>
  </aside>`;
}

// Card in the profile tab; stays available after the banner is dismissed
export function renderInstallCard(): string {
  return `
      <div id="install-app-card" class="hidden card-glass p-4 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="icon-box icon-box-emerald w-9 h-9 shrink-0">
              <i data-lucide="smartphone" class="w-4 h-4"></i>
            </div>
            <div>
              <h4 class="text-xs font-bold text-white">نصب اپلیکیشن</h4>
              <p class="text-12 text-zinc-400">جسم و اندیشه را مثل یک برنامه روی گوشی یا رایانه نصب کنید؛ تمرین‌ها بدون اینترنت هم ثبت می‌شوند.</p>
            </div>
          </div>
          <button type="button" onclick="installApp()" class="chth-btn chth-btn--primary chth-btn--sm whitespace-nowrap shrink-0">
            <i data-lucide="download" class="w-3.5 h-3.5"></i>
            <span>نصب اپلیکیشن</span>
          </button>
        </div>
        <ol id="install-ios-steps" class="hidden text-12 text-zinc-400 space-y-1.5 list-decimal ps-5">
          <li>در Safari دکمه‌ی <b class="text-white">اشتراک‌گذاری</b> <i data-lucide="share" class="inline w-3.5 h-3.5 align-[-2px]"></i> را بزنید.</li>
          <li>گزینه‌ی <b class="text-white">Add to Home Screen</b> را انتخاب کنید.</li>
          <li>روی <b class="text-white">Add</b> بزنید؛ آیکون برنامه به صفحه‌ی اصلی اضافه می‌شود.</li>
        </ol>
      </div>`;
}

export function renderInstallScript(): string {
  return String.raw`
    var deferredInstallPrompt = null;
    var INSTALL_DISMISSED_KEY = 'jesm_install_banner_dismissed';
    var installBannerHideTimer = null;

    function isStandaloneApp() {
      return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }
    function isIosDevice() {
      return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }
    function canInstallApp() {
      return !isStandaloneApp() && (!!deferredInstallPrompt || isIosDevice());
    }
    function installMotionReduced() {
      return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        || document.documentElement.getAttribute('data-motion') === 'reduce';
    }

    function showInstallBanner(banner) {
      if (!banner || !banner.hasAttribute('hidden')) return;
      if (installBannerHideTimer) { clearTimeout(installBannerHideTimer); installBannerHideTimer = null; }
      banner.classList.remove('chth-dismissing');
      banner.hidden = false;
      // Restart the enter animation when the toast is shown again in the same session.
      banner.style.animation = 'none';
      void banner.offsetWidth;
      banner.style.animation = '';
    }

    function hideInstallBanner(banner, then) {
      if (!banner || banner.hasAttribute('hidden')) { if (then) then(); return; }
      if (installBannerHideTimer) clearTimeout(installBannerHideTimer);
      banner.classList.add('chth-dismissing');
      var wait = installMotionReduced() ? 0 : 220;
      installBannerHideTimer = setTimeout(function() {
        installBannerHideTimer = null;
        banner.hidden = true;
        banner.classList.remove('chth-dismissing');
        if (then) then();
      }, wait);
    }

    function updateInstallUi() {
      var card = document.getElementById('install-app-card');
      if (card) card.classList.toggle('hidden', !canInstallApp());
      var banner = document.getElementById('install-banner');
      if (!banner) return;
      var dismissed = false;
      try { dismissed = !!localStorage.getItem(INSTALL_DISMISSED_KEY); } catch (e) {}
      // Only the browser's own prompt earns a banner; iOS users find the steps in the profile tab
      var shouldShow = !!deferredInstallPrompt && !dismissed && !isStandaloneApp();
      if (shouldShow) showInstallBanner(banner);
      else hideInstallBanner(banner);
    }

    function dismissInstallBanner() {
      try { localStorage.setItem(INSTALL_DISMISSED_KEY, '1'); } catch (e) {}
      hideInstallBanner(document.getElementById('install-banner'));
    }

    async function installApp() {
      if (deferredInstallPrompt) {
        var promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        promptEvent.prompt();
        try {
          var choice = await promptEvent.userChoice;
          if (choice && choice.outcome === 'dismissed') dismissInstallBanner();
        } catch (e) {}
        updateInstallUi();
        return;
      }
      if (isIosDevice()) {
        switchTab('profile');
        var steps = document.getElementById('install-ios-steps');
        if (steps) {
          steps.classList.remove('hidden');
          steps.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }
      showNotification('برای نصب، از منوی مرورگر گزینه‌ی «Install app» یا «Add to Home screen» را انتخاب کنید', 'info');
    }

    window.addEventListener('beforeinstallprompt', function(e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallUi();
    });
    window.addEventListener('appinstalled', function() {
      deferredInstallPrompt = null;
      updateInstallUi();
      showNotification('اپلیکیشن نصب شد؛ از صفحه‌ی اصلی اجرایش کنید', 'success');
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateInstallUi);
    else updateInstallUi();
  `;
}
