import { renderPublicAccentStyles, renderPublicPatterns, renderPublicNav, renderPublicFooter } from './appearanceUi';

// Public introduction with a local, illustrative workout preview. Sign-in uses existing auth.

const MARQUEE_MOVES = ['ددلیفت کلاسیک با هالتر', 'پرس سینه با هالتر', 'بارفیکس دست باز', 'گابلت اسکوات با دمبل', 'زیربغل هالتر خم', 'پرس سرشانه با دمبل نشسته', 'پلانک روی آرنج', 'لانج راه‌رفتنی با دمبل', 'شنا سوئدی استاندارد', 'جلو بازو با هالتر صاف ایستاده'];

// Chalk dust in the hero light: positions are fixed so the markup is stable between renders.
const DUST = Array.from({ length: 16 }, (_, i) => {
  const x = (i * 37 + 11) % 100, size = 2 + (i % 3), rise = 13 + (i * 5) % 11, delay = -((i * 3) % 14), drift = (i % 2 ? 1 : -1) * (18 + (i * 7) % 40);
  return `<i style="--x:${x}%;--s:${size}px;--t:${rise}s;--d:${delay}s;--dx:${drift}px"></i>`;
}).join('');

const MARQUEE = (hidden: boolean) => `<ul${hidden ? ' aria-hidden="true"' : ''}>${MARQUEE_MOVES.map(m => `<li>${m}</li>`).join('')}</ul>`;

export function renderLandingStyles(): string {
  const reduced = (s: string) => `
    ${s} :is(.landing-hero-img,.landing-hero h1,.landing-bar,.landing-bar i,.landing-bar::before,.landing-headline,.landing-sentence,.landing-cta,.landing-hero-glow,.landing-dust i,.landing-marquee-track,.landing-finale-ring,.landing-card::before) { animation:none !important; }
    ${s} .landing-dust { display:none; }
    ${s} .landing-hero-parallax, ${s} .landing-shot-mobile { transform:none !important; }
    ${s} .landing-marquee { overflow:visible; mask-image:none; -webkit-mask-image:none; }
    ${s} .landing-marquee-track { width:auto; flex-wrap:wrap; justify-content:center; }
    ${s} .landing-marquee ul[aria-hidden] { display:none; }
    ${s} .landing-manifesto h2.is-fill .w { transition:none; }`;
  return `<style>
    ${renderPublicAccentStyles('#landing-page')}
    #dashboard-shell[hidden], #landing-page[hidden] { display: none !important; }
    #landing-page { min-height:100svh; overflow:hidden; box-sizing:border-box; --landing-display:'Lalezar','Vazirmatn',sans-serif; --landing-mono:'JetBrains Mono',ui-monospace,monospace; --toward-end:left; --origin:right; }
    html[dir="ltr"] #landing-page { --toward-end:right; --origin:left; }
    :root:is(:lang(en),:lang(es),:lang(ru)) #landing-page { --landing-display:'Anton','Oswald','Plus Jakarta Sans',sans-serif; }
    :root:is(:lang(en),:lang(es),:lang(ru)) #landing-page :is(.landing-hero h1,.landing-manifesto h2,.landing-demo h2,.landing-showcase h2,.landing-finale h2,.landing-marquee li) { text-transform:uppercase; letter-spacing:0.01em; font-weight:400; }
    #landing-page *, #landing-page *::before, #landing-page *::after { box-sizing:border-box; }
    #landing-page :is(a,button) { touch-action:manipulation; }
    #landing-page a { text-decoration:none; }
    #landing-page :is(.landing-hero h1,.landing-manifesto h2,.landing-demo h2,.landing-showcase h2,.landing-finale h2,.landing-marquee li,.landing-headline) { font-family:var(--landing-display); font-weight:400; }
    #landing-page .public-index { font-family:var(--landing-mono); font-feature-settings:normal; }

    /* Hero: one full-bleed photograph, the brand over it. The photo is graphite and takes its colour from the accent. */
    .landing-hero { min-height:max(100svh,40rem); margin-top:calc(-1 * var(--chth-nav-space)); position:relative; display:flex; align-items:center; padding:calc(5rem + var(--chth-nav-space)) 6vw 5.5rem; isolation:isolate; overflow:hidden; background:var(--bg-sunken); }
    .landing-hero-media { position:absolute; inset:0; z-index:-1; overflow:hidden; }
    .landing-hero-parallax { position:absolute; inset:-6% 0; transform:translate3d(0,var(--hero-shift,0px),0); will-change:transform; }
    .landing-hero-flip { position:absolute; inset:0; }
    html[dir="rtl"] .landing-hero-flip { transform:scaleX(-1); }
    .landing-hero-img { display:block; width:100%; height:100%; object-fit:cover; object-position:62% 68%; filter:grayscale(1) contrast(1.1) brightness(1.3); transform:scale(1.04); animation:landing-img-in var(--chth-dur-2000) var(--ease-out) backwards; }
    .landing-hero-glow { position:absolute; inset-inline-start:-18%; top:6%; width:62%; aspect-ratio:1; background:radial-gradient(closest-side,color-mix(in srgb,var(--accent) 42%,transparent),transparent); mix-blend-mode:screen; animation:landing-breathe 7s ease-in-out infinite; }
    .landing-hero-media::after { content:''; position:absolute; inset:0; pointer-events:none;
      background:
        linear-gradient(to var(--toward-end), color-mix(in srgb,var(--bg) 88%,transparent) 0%, color-mix(in srgb,var(--bg) 55%,transparent) 42%, transparent 78%),
        linear-gradient(to top, var(--bg) 0%, color-mix(in srgb,var(--bg) 70%,transparent) 14%, transparent 46%),
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E"); }
    html.light #landing-page .landing-hero-img { filter:grayscale(1) invert(1) contrast(.92) brightness(1.02); }
    html.light #landing-page .landing-hero-glow { mix-blend-mode:multiply; background:radial-gradient(closest-side,color-mix(in srgb,var(--accent) 26%,transparent),transparent); }
    .landing-dust { position:absolute; inset:0; pointer-events:none; overflow:hidden; }
    .landing-dust i { position:absolute; bottom:-3%; inset-inline-start:var(--x); width:var(--s); height:var(--s); border-radius:50%; background:var(--text); opacity:0; animation:landing-dust var(--t) linear var(--d) infinite; }

    .landing-hero-copy { width:min(100%,70rem); min-width:0; position:relative; }
    .landing-hero h1 { font-size:clamp(4.75rem,12.5vw,12.5rem); line-height:1.02; letter-spacing:0; margin:0; padding-block:0.04em; color:var(--text); animation:landing-title-in var(--chth-dur-1000) var(--ease-out) var(--chth-dur-200) backwards; }
    .landing-bar { display:flex; align-items:center; gap:var(--chth-space-6); width:min(26rem,72%); margin:var(--chth-space-20) 0 var(--chth-space-28); }
    .landing-bar::before { content:''; flex:1; height:3px; background:var(--accent); transform-origin:var(--origin); animation:landing-bar-in var(--chth-dur-1000) var(--ease-out) var(--chth-dur-600) backwards; }
    .landing-bar i { width:7px; height:26px; border-radius:2px; background:var(--accent); animation:landing-plate-in var(--chth-dur-400) var(--ease-out) backwards; }
    .landing-bar i:nth-of-type(1) { height:34px; animation-delay:var(--chth-dur-1000); }
    .landing-bar i:nth-of-type(2) { animation-delay:1100ms; }
    .landing-headline { font-size:clamp(1.875rem,4vw,3.25rem); line-height:1.35; margin:0 0 var(--chth-space-12); color:var(--text); animation:landing-enter var(--chth-dur-800) var(--ease-out) 750ms backwards; text-wrap:balance; }
    .landing-sentence { font-size:var(--chth-text-18); line-height:1.8; color:var(--text-2); margin:0 0 var(--chth-space-36); max-width:34rem; animation:landing-enter var(--chth-dur-800) var(--ease-out) 880ms backwards; }
    .landing-cta { display:flex; flex-wrap:wrap; gap:var(--chth-space-12); animation:landing-enter var(--chth-dur-800) var(--ease-out) 1000ms backwards; }
    #landing-page .landing-cta .public-button.is-outline { background:color-mix(in srgb,var(--bg) 55%,transparent); border-color:var(--line-strong); color:var(--text); }

    /* Movement ticker */
    .landing-marquee { overflow:hidden; border-block:1px solid var(--line); padding-block:var(--chth-space-20); mask-image:linear-gradient(to right,transparent,#000 7%,#000 93%,transparent); -webkit-mask-image:linear-gradient(to right,transparent,#000 7%,#000 93%,transparent); --mq-dir:-1; }
    html[dir="rtl"] .landing-marquee { --mq-dir:1; }
    .landing-marquee-track { display:flex; width:max-content; animation:landing-marquee 70s linear infinite; }
    .landing-marquee ul { display:flex; flex:none; margin:0; padding:0; list-style:none; }
    .landing-marquee li { display:flex; align-items:center; font-size:clamp(1.75rem,3.4vw,2.75rem); line-height:1.5; color:var(--text-3); white-space:nowrap; transition:color var(--dur-base) ease; }
    .landing-marquee li::after { content:''; width:10px; height:10px; margin-inline:clamp(1.5rem,3vw,2.75rem); background:var(--accent); transform:rotate(45deg); flex:none; opacity:.8; }
    .landing-marquee:is(:hover,:focus-within) .landing-marquee-track { animation-play-state:paused; }

    /* Manifesto: the statement fills in as it scrolls into view */
    .landing-manifesto { text-align:center; padding:6.75rem 5vw var(--chth-space-80); background:radial-gradient(60% 90% at 50% 0%,var(--accent-soft),transparent 70%); }
    #landing-page .landing-manifesto .public-kicker { margin:0 0 var(--chth-space-32); color:var(--text-2); }
    .landing-manifesto h2 { font-size:clamp(3rem,8vw,7.5rem); line-height:1.3; letter-spacing:0; color:var(--text-3); margin:0; }
    .landing-manifesto h2 span { color:var(--text); }
    .landing-manifesto h2.is-fill, .landing-manifesto h2.is-fill span { color:var(--text-3); }
    .landing-manifesto h2.is-fill .w { transition:color var(--dur-slow,320ms) var(--ease-out); }
    .landing-manifesto h2.is-fill .w.on { color:var(--text); }

    /* Feature cards: each one draws its accent rule when it arrives */
    .landing-features { padding:0 5vw var(--chth-space-80); display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--chth-space-20); }
    .landing-card { position:relative; padding:var(--chth-space-56) var(--chth-space-40); overflow:hidden; }
    .landing-card::before { content:''; position:absolute; top:0; inset-inline:0; height:3px; background:var(--accent); transform-origin:var(--origin); transition:transform var(--chth-dur-1000) var(--ease-out) var(--chth-dur-300); }
    .landing-card[data-pending]::before { transform:scaleX(0); }
    #landing-page .landing-card .public-index { display:block; margin-bottom:var(--chth-space-48); }
    .landing-card h3 { font-size:var(--chth-text-36); line-height:1.4; font-weight:700; letter-spacing:-0.01em; margin:0 0 var(--chth-space-20); overflow-wrap:anywhere; }
    .landing-card p { font-size:var(--chth-text-16); line-height:1.9; color:var(--text-2); margin:0; }

    /* App showcase: the real screens on a drafting grid */
    .landing-showcase { padding:0 5vw 6.25rem; }
    #landing-page .landing-showcase .public-kicker { margin:0 0 var(--chth-space-16); }
    .landing-showcase h2 { font-size:clamp(2.5rem,5.5vw,4.75rem); line-height:1.3; margin:0 0 var(--chth-space-40); letter-spacing:0; }
    .landing-stage { position:relative; overflow:hidden; border:1px solid var(--line); border-radius:var(--r-xl); padding:clamp(1.25rem,4vw,3.5rem) clamp(1.25rem,4vw,3.5rem) 0; min-height:0;
      background:
        radial-gradient(70% 100% at 85% 0%,var(--accent-soft),transparent 70%),
        repeating-linear-gradient(0deg,var(--line) 0 1px,transparent 1px 44px),
        repeating-linear-gradient(90deg,var(--line) 0 1px,transparent 1px 44px),
        var(--surface); }
    .landing-shot { display:block; max-width:100%; height:auto; border:1px solid var(--line-strong); }
    .landing-shot-desktop { width:86%; border-radius:var(--r-lg) var(--r-lg) 0 0; border-bottom:0; }
    .landing-shot-mobile { position:absolute; inset-inline-end:clamp(1.25rem,6vw,5rem); bottom:-14%; width:min(23%,14rem); border-radius:var(--r-xl); transform:translate3d(0,var(--shot-shift,0px),0); }

    /* Interactive demo */
    .landing-demo { margin:0 5vw 6.25rem; display:grid; grid-template-columns:1fr 1fr; gap:var(--chth-space-64); align-items:center; padding:var(--chth-space-56); }
    #landing-page .landing-demo .public-kicker { margin:0 0 var(--chth-space-20); }
    .landing-demo h2 { font-size:clamp(2.25rem,4.4vw,3.75rem); line-height:1.35; letter-spacing:0; margin:0 0 var(--chth-space-16); overflow-wrap:anywhere; }
    .landing-demo p { color:var(--text-2); font-size:var(--chth-text-16); line-height:1.9; margin:0; }
    .landing-demo .landing-demo-note { font-size:var(--chth-text-13); color:var(--text-3); }
    .landing-goals { display:flex; flex-wrap:wrap; gap:var(--chth-space-8); margin:var(--chth-space-28) 0 var(--chth-space-20); }
    #landing-page .landing-goal.public-chip, #landing-page .landing-preview-head .public-chip { border-radius:var(--r-sm); }
    /* Inset well: the app's .well */
    .landing-preview { background:var(--surface-2); border:1px solid var(--line); border-radius:var(--r-md); padding:var(--chth-space-28); min-width:0; }
    .landing-preview-head { display:flex; justify-content:space-between; align-items:center; gap:var(--chth-space-16); margin-bottom:var(--chth-space-24); }
    .landing-preview-head > div { min-width:0; }
    .landing-preview-head span:not(.public-chip) { color:var(--text-3); font-size:var(--chth-text-12); }
    .landing-preview-head strong { font-size:var(--chth-text-20); font-weight:700; }
    #landing-page .landing-preview-head .public-chip { flex-shrink:0; }
    .landing-exercise { display:flex; justify-content:space-between; align-items:center; gap:var(--chth-space-12); padding:var(--chth-space-18) 0; border-top:1px solid var(--line); overflow-wrap:anywhere; }
    .landing-exercise strong { font-weight:600; font-size:var(--chth-text-16); }
    .landing-exercise span { color:var(--text-2); font-size:var(--chth-text-14); flex-shrink:0; }
    .landing-preview-foot { display:flex; flex-wrap:wrap; justify-content:space-between; gap:var(--chth-space-12); padding-top:var(--chth-space-20); border-top:1px solid var(--line); color:var(--text-3); font-size:var(--chth-text-13); }
    .landing-preview-foot a { color:var(--accent-text); font-weight:600; }

    /* Finale: the plate dial from the old hero turns slowly behind the call to action */
    .landing-finale { position:relative; isolation:isolate; overflow:hidden; text-align:center; padding:var(--chth-space-96) var(--chth-space-24) 7.5rem; border-top:1px solid var(--line); }
    .landing-finale-ring { position:absolute; z-index:-1; top:50%; left:50%; width:min(92vw,46rem); aspect-ratio:1; margin:calc(min(92vw,46rem) / -2) 0 0 calc(min(92vw,46rem) / -2); border-radius:50%; opacity:.55;
      background:conic-gradient(from -35deg,var(--accent),color-mix(in srgb,var(--accent) 45%,var(--surface-3)) 120deg,color-mix(in srgb,var(--accent) 12%,var(--surface)) 200deg,color-mix(in srgb,var(--accent) 45%,var(--surface-3)) 280deg,var(--accent));
      mask:radial-gradient(farthest-side,transparent calc(100% - 18px),#000 calc(100% - 17px)),repeating-conic-gradient(#000 0deg 9deg,transparent 9deg 10deg); mask-composite:intersect; -webkit-mask-composite:source-in;
      animation:landing-spin 90s linear infinite; }
    #landing-page .landing-finale .public-kicker { margin:0 0 var(--chth-space-32); color:var(--text-2); }
    .landing-finale h2 { font-size:clamp(3rem,8vw,7rem); line-height:1.25; letter-spacing:0; margin:0 0 var(--chth-space-36); }

    /* Motion: the hero settles in once, the ticker runs, sections reveal on scroll */
    @keyframes landing-enter { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
    @keyframes landing-img-in { from { opacity:0; transform:scale(1.16); } to { opacity:1; transform:scale(1.04); } }
    @keyframes landing-title-in { from { opacity:0; transform:translateY(.22em); clip-path:inset(0 0 100% 0); } to { opacity:1; transform:none; clip-path:inset(-0.3em -0.2em -0.3em -0.2em); } }
    @keyframes landing-bar-in { from { transform:scaleX(0); } to { transform:scaleX(1); } }
    @keyframes landing-plate-in { from { opacity:0; transform:scaleY(0); } to { opacity:1; transform:scaleY(1); } }
    @keyframes landing-breathe { 0%,100% { opacity:.55; transform:scale(.96); } 50% { opacity:1; transform:scale(1.04); } }
    @keyframes landing-dust { 0% { opacity:0; transform:translate3d(0,0,0); } 15% { opacity:.55; } 85% { opacity:.35; } 100% { opacity:0; transform:translate3d(var(--dx),-72svh,0); } }
    @keyframes landing-marquee { to { transform:translate3d(calc(var(--mq-dir) * 50%),0,0); } }
    @keyframes landing-spin { to { transform:rotate(360deg); } }
    .landing-reveal { transition:opacity var(--chth-dur-600) var(--ease-out),transform var(--chth-dur-600) var(--ease-out),border-color var(--dur-fast) ease; }
    .landing-reveal[data-pending] { opacity:0; transform:translateY(24px); }
    .landing-reveal[data-pending]:focus-within { opacity:1; transform:none; transition:none; }
    .landing-card:nth-child(2) { transition-delay:50ms; }
    .landing-card:nth-child(3) { transition-delay:var(--chth-dur-100); }

    @media (hover:hover) and (pointer:fine) {
      #landing-page .landing-card:hover { border-color:var(--line-strong); }
      .landing-marquee li:hover { color:var(--text); }
    }
    @media(max-width:1000px) and (min-width:761px) { .landing-card { padding:var(--chth-space-36) var(--chth-space-24); } .landing-card h3 { font-size:var(--chth-text-28); } .landing-demo { gap:var(--chth-space-32); padding:var(--chth-space-36); } }
    @media(max-width:760px) {
      .landing-hero { align-items:flex-start; padding:calc(5.5rem + var(--chth-nav-space)) 1.25rem 4rem; min-height:max(100svh,38rem); }
      .landing-hero-img { object-position:66% 70%; }
      .landing-hero h1 { font-size:clamp(4.5rem,24vw,8rem); }
      .landing-headline { font-size:clamp(1.625rem,7vw,2.25rem); } .landing-sentence { font-size:var(--chth-text-16); }
      .landing-hero-media::after { background:linear-gradient(to bottom,color-mix(in srgb,var(--bg) 80%,transparent) 0%,color-mix(in srgb,var(--bg) 45%,transparent) 50%,transparent 80%),linear-gradient(to top,var(--bg) 0%,transparent 30%); }
      .landing-manifesto { padding:var(--chth-space-80) var(--chth-space-20); }
      .landing-features { grid-template-columns:1fr; padding:0 var(--chth-space-20) var(--chth-space-80); } .landing-card { padding:var(--chth-space-40); } #landing-page .landing-card .public-index { margin-bottom:var(--chth-space-28); }
      .landing-showcase { padding:0 var(--chth-space-20) var(--chth-space-80); } .landing-shot-desktop { width:100%; } .landing-shot-mobile { width:34%; bottom:-10%; }
      .landing-demo { grid-template-columns:1fr; gap:var(--chth-space-28); margin:0 var(--chth-space-20) var(--chth-space-80); padding:var(--chth-space-28) var(--chth-space-20); } .landing-preview { padding:var(--chth-space-20); } .landing-preview-head strong { font-size:var(--chth-text-18); }
    }
    @media(max-width:420px) { .landing-card { padding:var(--chth-space-32) var(--chth-space-24); } .landing-exercise { flex-wrap:wrap; gap:var(--chth-space-6); } }
    @media (prefers-reduced-motion:reduce) { ${reduced('#landing-page')} }
    ${reduced('html[data-motion="reduce"] #landing-page')}
  </style>${renderPublicPatterns('#landing-page')}`;
}

export function renderLandingPage(): string {
  return `<div id="landing-page">
    ${renderPublicNav('/', { themeToggle: true })}
    <main>
      <section class="landing-hero" aria-labelledby="landing-title">
        <div class="landing-hero-media" aria-hidden="true">
          <div class="landing-hero-parallax">
            <div class="landing-hero-flip"><img class="landing-hero-img" src="/landing/hero.webp" alt="" width="1920" height="1080" fetchpriority="high" decoding="async"></div>
            <span class="landing-hero-glow"></span>
          </div>
          <span class="landing-dust">${DUST}</span>
        </div>
        <div class="landing-hero-copy">
          <h1 id="landing-title">جسم و اندیشه</h1>
          <span class="landing-bar" aria-hidden="true"><i></i><i></i></span>
          <p class="landing-headline">تمرین با هدف. پیشرفت با آگاهی.</p>
          <p class="landing-sentence">برنامه‌ات، تمرین‌هایت، مسیر پیشرفتت. یک‌جا.</p>
          <div class="landing-cta">
            <a class="landing-button landing-primary public-button" href="/api/auth/login"><span aria-hidden="true">↖</span> با حساب CHTH شروع کن</a>
            <a class="landing-button public-button is-outline" href="/programs">همه برنامه‌ها</a>
          </div>
        </div>
      </section>
      <div class="landing-marquee" aria-hidden="true"><div class="landing-marquee-track">${MARQUEE(false)}${MARQUEE(true)}</div></div>
      <section class="landing-manifesto landing-reveal" id="landing-manifesto" aria-labelledby="landing-statement">
        <p class="public-kicker">هر تمرین، یک قدم به جلو</p>
        <h2 id="landing-statement">فقط تمرین نکن.<br><span>پیشرفتت را ببین.</span></h2>
      </section>
      <section class="landing-features" aria-label="امکانات جسم و اندیشه">
        <article class="landing-card public-card landing-reveal"><span class="public-index" dir="ltr">01 / PLAN</span><h3>مسیر خودت را بساز.</h3><p>از برنامه‌های آماده شروع کن یا روتین خودت را بچین. تمرین‌ها را با هدف و زمانت هماهنگ کن.</p></article>
        <article class="landing-card public-card landing-reveal"><span class="public-index" dir="ltr">02 / TRAIN</span><h3>هر ست را ثبت کن.</h3><p>وزنه، تکرار و جلسه‌های تمرینت را ثبت کن. برای تمرین بعدی، بدان دقیقاً از کجا ادامه بدهی.</p></article>
        <article class="landing-card public-card landing-reveal"><span class="public-index" dir="ltr">03 / GROW</span><h3>روندت را بشناس.</h3><p>تاریخچه تمرین و رکوردهای شخصی‌ات را ببین. قدم‌های کوچک امروز، پیشرفت فردای تو هستند.</p></article>
      </section>
      <section class="landing-showcase landing-reveal" aria-labelledby="landing-showcase-title">
        <p class="public-kicker">نگاهی به داخل برنامه</p>
        <h2 id="landing-showcase-title">ساده، سریع، مال خودت.</h2>
        <div class="landing-stage">
          <img class="landing-shot landing-shot-desktop" src="/screenshots/desktop-dashboard.webp" alt="داشبورد برنامه روی دسکتاپ" width="1440" height="900" loading="lazy" decoding="async">
          <img class="landing-shot landing-shot-mobile" src="/screenshots/mobile-plan.webp" alt="برنامه هفتگی روی موبایل" width="390" height="844" loading="lazy" decoding="async">
        </div>
      </section>
      <section class="landing-demo public-card is-large landing-reveal" aria-labelledby="landing-demo-title">
        <div>
          <p class="public-kicker">قبل از شروع، امتحان کن</p>
          <h2 id="landing-demo-title">هدفت را انتخاب کن.<br>مسیرت را تصور کن.</h2>
          <p>یک نگاه به شکل برنامه‌ات. هدف‌های مختلف را لمس کن و ببین یک جلسه تمرین چطور می‌تواند باشد.</p>
          <div class="landing-goals" role="group" aria-label="انتخاب هدف برای پیش‌نمایش تمرین">
            <button type="button" class="landing-goal public-chip" data-goal="strength" aria-pressed="true" aria-controls="landing-preview-content">قدرت بیشتر</button>
            <button type="button" class="landing-goal public-chip" data-goal="muscle" aria-pressed="false" aria-controls="landing-preview-content">عضله‌سازی</button>
            <button type="button" class="landing-goal public-chip" data-goal="fitness" aria-pressed="false" aria-controls="landing-preview-content">آمادگی عمومی</button>
          </div>
          <p class="landing-demo-note">این فقط یک نمونه است؛ برنامه اصلی را متناسب با خودت می‌سازی.</p>
        </div>
        <div class="landing-preview">
          <div id="landing-preview-content" aria-live="polite" aria-atomic="true">
            <div class="landing-preview-head"><div><span>پیش‌نمایش یک جلسه</span><br><strong data-preview-title>پایه‌های قدرت</strong></div><span class="public-chip is-accent" data-preview-time>۴۵ دقیقه</span></div>
            <div class="landing-exercise"><strong data-preview-name>اسکوات</strong><span data-preview-sets>۳ ست × ۵ تکرار</span></div>
            <div class="landing-exercise"><strong data-preview-name>پرس سینه</strong><span data-preview-sets>۳ ست × ۵ تکرار</span></div>
            <div class="landing-exercise"><strong data-preview-name>زیربغل هالتر</strong><span data-preview-sets>۳ ست × ۶ تکرار</span></div>
          </div>
          <div class="landing-preview-foot"><span>نمونه تمرین · بدون نیاز به حساب</span><a href="/programs">دیدن برنامه‌ها ↖</a></div>
        </div>
      </section>
      <section class="landing-finale landing-reveal"><div class="landing-finale-ring" aria-hidden="true"></div><p class="public-kicker">قدم بعدی از همین‌جا شروع می‌شود</p><h2>برای خودت وقت بگذار.</h2><a class="landing-button landing-primary public-button" href="/api/auth/login">شروع با حساب CHTH <span aria-hidden="true">↖</span></a></section>
    </main>
    ${renderPublicFooter()}
  </div>
  <script>
    (() => {
      const page = document.getElementById('landing-page');
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const shouldReduce = () => reducedMotion.matches || document.documentElement.getAttribute('data-motion') === 'reduce';
      const preview = page.querySelector('#landing-preview-content');
      const samples = {
        strength: { title:'پایه‌های قدرت', time:'۴۵ دقیقه', names:['اسکوات','پرس سینه','زیربغل هالتر'], sets:['۳ ست × ۵ تکرار','۳ ست × ۵ تکرار','۳ ست × ۶ تکرار'] },
        muscle: { title:'ساختن عضله، قدم به قدم', time:'۵۵ دقیقه', names:['پرس دمبل','لت سیم‌کش','نشر جانب'], sets:['۳ ست × ۱۰ تکرار','۳ ست × ۱۲ تکرار','۳ ست × ۱۵ تکرار'] },
        fitness: { title:'حرکت برای حال بهتر', time:'۳۰ دقیقه', names:['اسکوات با وزن بدن','شنا روی نیمکت','پیاده‌روی تند'], sets:['۳ ست × ۱۲ تکرار','۳ ست × ۸ تکرار','۱۵ دقیقه'] }
      };
      let animation;
      const settleMotion = () => {
        if (!shouldReduce()) return;
        if (animation) animation.cancel();
        page.querySelectorAll('[data-pending]').forEach(item => item.removeAttribute('data-pending'));
        fillWords(1);
      };
      reducedMotion.addEventListener('change', settleMotion);
      new MutationObserver(settleMotion).observe(document.documentElement, {attributes:true,attributeFilter:['data-motion']});
      page.querySelectorAll('[data-goal]').forEach(button => {
        button.addEventListener('click', event => {
          if (button.getAttribute('aria-pressed') === 'true') return;
          const sample = samples[button.dataset.goal];
          page.querySelectorAll('[data-goal]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
          preview.querySelector('[data-preview-title]').textContent = sample.title;
          preview.querySelector('[data-preview-time]').textContent = sample.time;
          preview.querySelectorAll('[data-preview-name]').forEach((item, i) => item.textContent = sample.names[i]);
          preview.querySelectorAll('[data-preview-sets]').forEach((item, i) => item.textContent = sample.sets[i]);
          if (animation) animation.cancel();
          if (event.detail && preview.animate) {
            animation = preview.animate(shouldReduce() ? [{opacity:.6},{opacity:1}] : [{opacity:.4,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}], {duration:200,easing:'cubic-bezier(0.23, 1, 0.32, 1)'});
          }
        });
      });
      page.querySelectorAll('a[href="#landing-manifesto"]').forEach(link => {
        link.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          const target = page.querySelector('#landing-manifesto');
          target.scrollIntoView({behavior:shouldReduce() || !event.detail ? 'instant' : 'smooth',block:'start'});
          target.setAttribute('tabindex','-1');
          target.focus({preventScroll:true});
          window.history.replaceState(null,'','#landing-manifesto');
        });
      });
      if ('IntersectionObserver' in window && !shouldReduce()) {
        const observer = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              entry.target.removeAttribute('data-pending');
              observer.unobserve(entry.target);
            }
          });
        }, {threshold:.12});
        page.querySelectorAll('.landing-reveal').forEach(item => {
          item.setAttribute('data-pending','');
          observer.observe(item);
        });
      }

      // The manifesto lights up word by word as it scrolls through; the hero photo and the app
      // screens drift at their own pace. One passive scroll listener drives all three.
      const statement = page.querySelector('#landing-statement');
      const hero = page.querySelector('.landing-hero');
      const parallax = page.querySelector('.landing-hero-parallax');
      const stage = page.querySelector('.landing-stage');
      let words = [];
      const fillWords = amount => words.forEach((word, i) => word.classList.toggle('on', i < Math.round(amount * words.length)));
      const splitWords = node => {
        Array.from(node.childNodes).forEach(child => {
          if (child.nodeType === 3) {
            const frag = document.createDocumentFragment();
            child.textContent.split(/(\\s+)/).forEach(part => {
              if (!part) return;
              if (/^\\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              const word = document.createElement('span');
              word.className = 'w';
              word.textContent = part;
              frag.appendChild(word);
              words.push(word);
            });
            child.replaceWith(frag);
          } else if (child.nodeType === 1 && child.tagName !== 'BR') splitWords(child);
        });
      };
      splitWords(statement);
      statement.classList.add('is-fill');
      const update = () => {
        ticking = false;
        const vh = window.innerHeight;
        if (shouldReduce()) { fillWords(1); return; }
        const heroBox = hero.getBoundingClientRect();
        if (heroBox.bottom > 0) parallax.style.setProperty('--hero-shift', Math.round(-heroBox.top * 0.18) + 'px');
        const box = statement.getBoundingClientRect();
        fillWords(Math.min(1, Math.max(0, (vh * 0.82 - box.top) / (box.height + vh * 0.2))));
        const stageBox = stage.getBoundingClientRect();
        if (stageBox.top < vh && stageBox.bottom > 0) stage.style.setProperty('--shot-shift', Math.round((stageBox.top - vh * 0.5) * -0.12) + 'px');
      };
      let ticking = false;
      const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
      window.addEventListener('scroll', request, {passive:true});
      window.addEventListener('resize', request);
      update();
    })();
  </script>`;
}
