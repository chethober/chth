// ============================================================================
// Single Page Application (SPA) HTML / JS / CSS for جسم و اندیشه
// Styled by the "Iron & Ember" design system in theme.ts
// Interactive To-Do Workout Tracker & Same-Page Inline Program Builder
// ============================================================================

import { renderThemeStyles, ACCENTS, DEFAULT_PREFS } from './theme';
import { renderAppearanceHead } from './appearanceUi';
import { TEXT_LIMITS } from '../lib/limits';
import { renderLandingPage, renderLandingStyles } from './landingUi';
import { 
  renderTopNavbar, 
  renderMobileBottomNav, 
  renderToastAndDialogs,
  cardSkeletons
} from './components';
import { 
  renderSmartSuggestionsSection, 
  renderPreloadedPresetsExplorer, 
  renderProfileSuggestionsBanner, 
  renderPresetsClientScript 
} from './presetsUi';
import {
  renderWeeklyPlanStyles,
  renderWeeklyPlanSection,
  renderWeeklyPlanClientScript
} from './weeklyPlanUi';
import {
  renderCheckinStyles,
  renderCheckinModal,
  renderCheckinClientScript
} from './checkinUi';
import { renderActivationSection, renderActivationScript } from './activationUi';
import { renderShareCardSection, renderShareCardScript } from './shareCardUi';
import { renderProgressionScript } from './progressionUi';
import { renderOfflineScript } from './offlineUi';
import { renderInstallHead, renderSyncIndicator, renderInstallBanner, renderInstallCard, renderInstallScript } from './installUi';
import { renderNotifyCard, renderNotifyScript } from './notifyUi';
import { renderAgentsCard, renderAgentsScript } from './agentsUi';
import { BODY_PATHS } from './bodyPaths';

export function renderAppHtml(): string {
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>جسم و اندیشه | سامانه هوشمند تمرین و بدنسازی</title>
  <meta name="description" content="سامانه مدیریت پیشرفته تمرین، برنامه‌ریزی هوشمند، ثبت رکوردهای شخصی، پروفایل اهداف و بانک جامع حرکات بدنسازی">

  <!-- Early Theme Initialization to Prevent FOUC -->
  <script>
    (function() {
      try {
        var t = localStorage.getItem('jesm_theme') || localStorage.getItem('chth_theme') || 'dark';
        var isDark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
        document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
        if (isDark) {
          document.documentElement.classList.add('dark');
          document.documentElement.classList.remove('light');
        } else {
          document.documentElement.classList.add('light');
          document.documentElement.classList.remove('dark');
        }
        var p = JSON.parse(localStorage.getItem('jesm_prefs') || '{}');
        ['accent', 'text', 'radius', 'motion'].forEach(function(k) {
          if (p[k]) document.documentElement.setAttribute('data-' + k, p[k]);
        });
      } catch(e) {}
    })();
  </script>
  
  <!-- Favicon & app icons -->
  <link rel="icon" type="image/svg+xml" href="/icons/favicon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32x32.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png">
  <link rel="manifest" href="/icons/site.webmanifest">

  <!-- Fonts: Vazirmatn variable for text; Lalezar (Persian/Arabic) and Anton (Latin, Oswald for Cyrillic) for the landing display type; JetBrains Mono for its index labels -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300..900&family=Lalezar&family=Anton&family=Oswald:wght@500&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
  <meta name="theme-color" content="#0E0F11" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#F6F6F4" media="(prefers-color-scheme: light)">
  ${renderInstallHead()}

  <!-- Tailwind CSS CDN -->
  <script src="https://cdn.tailwindcss.com"></script>
  
  <!-- Unified Theme Configuration & Styled Components CSS -->
  ${renderThemeStyles()}
  ${renderAppearanceHead()}
  ${renderLandingStyles()}
  ${renderWeeklyPlanStyles()}
  ${renderCheckinStyles()}

  <!-- Lucide Icons CDN -->
  <script src="https://unpkg.com/lucide@latest"></script>
  <!-- Chart.js for Volume Progression -->
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <!-- Canvas Confetti for PR and Goal Finish celebrations -->
  <script src="https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js"></script>
</head>
<body class="min-h-screen flex flex-col antialiased">

  ${renderLandingPage()}
  ${renderToastAndDialogs()}
  ${renderSyncIndicator()}
  ${renderInstallBanner()}
  ${renderCheckinModal()}
  <div id="dashboard-shell" hidden>
  <!-- Top Desktop Navigation Bar -->
  ${renderTopNavbar()}

  <!-- Top Mobile Header -->



  <!-- ================= MAIN CONTENT CONTAINER ================= -->
  <main class="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-2 pb-28 md:pb-32 space-y-6">
    
    <!-- ======================================================= -->
    <!-- TAB 1: MAIN DASHBOARD                                   -->
    <!-- ======================================================= -->
    <section id="tab-dashboard" class="tab-content space-y-6">
      
      ${renderActivationSection(renderShareCardSection())}
      <!-- Hero: this week's bar, loaded one plate pair per finished session -->
      <div class="hero-panel p-5 md:p-8 grid md:grid-cols-[1.1fr_1fr] gap-6 md:gap-10 items-center">
        <div class="space-y-4">
          <h2 id="hero-greeting" class="hero-title text-white">آماده‌ی تمرین امروز؟</h2>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="chth-badge chth-badge--warning">
              <i data-lucide="flame" class="w-3.5 h-3.5"></i>
              <span id="hero-streak-text">استریک: ۰ روز</span>
            </span>
            <button onclick="switchTab('profile')" class="chth-badge chth-badge--neutral cursor-pointer">
              <i data-lucide="target" class="w-3.5 h-3.5"></i>
              <span id="hero-goal-badge">هدف: تنظیم نشده</span>
            </button>
          </div>
          <div class="flex items-center gap-2.5 pt-1">
            <button onclick="startQuickWorkout()" class="chth-btn chth-btn--primary chth-btn--lg flex-1 sm:flex-none">
              <i data-lucide="play" class="w-4 h-4 fill-current"></i>
              <span>تمرین آزاد</span>
            </button>
            <button onclick="switchTab('movements')" class="chth-btn chth-btn--secondary chth-btn--lg flex-1 sm:flex-none">
              <span>برنامه‌های من</span>
            </button>
          </div>
        </div>

        <figure class="barbell space-y-3" aria-labelledby="barbell-caption">
          <div id="hero-barbell"></div>
          <figcaption id="barbell-caption" class="barbell-caption text-center">
            <strong id="barbell-done">۰</strong> از <span id="barbell-target">۴</span> جلسه هدف این هفته
          </figcaption>
        </figure>
      </div>

      <!-- ================= ONGOING WORKOUT CARD ================= -->
      <div id="dashboard-active-workout-container" class="hidden space-y-6">
        <div class="card-glass p-5 md:p-6 space-y-5 card-accent">
          
          <!-- Active Workout Header -->
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b pb-4 border-[color:var(--line)]">
            <div class="flex items-center gap-3 min-w-0">
              <div class="icon-box icon-box-emerald w-11 h-11 shrink-0">
                <i data-lucide="list-checks" class="w-5 h-5 text-accent"></i>
              </div>
              <div>
                <div class="flex items-center gap-2">
                  <span class="inline-block w-2 h-2 rounded-full bg-accent"></span>
                  <h3 id="active-session-title" class="text-base md:text-lg font-black text-white">تمرین زنده</h3>
                </div>
                <div class="flex items-center gap-3 text-xs text-zinc-400 mt-0.5">
                  <span>زمان: <strong id="active-timer-display" class="text-accent font-mono font-bold">۰۰:۰۰:۰۰</strong></span>
                  <span>حجم کل: <strong id="active-session-volume" class="text-accent font-mono font-bold">۰</strong> کیلوگرم</span>
                </div>
              </div>
            </div>

            <!-- Action Controls: one row on every width -->
            <div class="flex items-center gap-2">
              <button onclick="openAddExerciseToSessionModal()" data-chth-tip="افزودن حرکت" class="chth-btn chth-btn--secondary chth-btn--md">
                <i data-lucide="plus" class="w-4 h-4 text-accent"></i>
                <span>حرکت</span>
              </button>
              <button onclick="finishActiveWorkout()" class="chth-btn chth-btn--primary chth-btn--md flex-1 md:flex-none">
                <i data-lucide="check-circle-2" class="w-4 h-4"></i>
                <span>پایان تمرین</span>
              </button>
              <button onclick="discardActiveWorkout()" aria-label="لغو تمرین" data-chth-tip="لغو تمرین" class="chth-btn chth-btn--danger chth-btn--icon">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          <!-- Progress Bar Indicator -->
          <div class="well-sunken space-y-2 p-3">
            <div class="flex items-center justify-between text-xs">
              <span id="todo-progress-text" class="text-zinc-300 font-medium">پیشرفت تمرین: ۰ از ۰ ست انجام شد</span>
              <span id="todo-progress-percent" class="text-accent font-mono font-bold">۰٪</span>
            </div>
            <div class="progress-track">
              <div id="todo-progress-bar" class="progress-bar-emerald" style="width: 0%"></div>
            </div>
          </div>

          <!-- Ongoing Routine Modular Exercises List -->
          <div id="active-exercises-list" class="space-y-3">
            <!-- Populated dynamically via renderActiveWorkoutTodoList -->
          </div>
        </div>
      </div>

      <!-- 4 Work Progress Stat Cards -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <!-- Streak -->
        <div class="stat-tile">
          <p class="stat-label">استریک تمرین</p>
          <h3 id="stat-streak" class="stat-value">۰ روز</h3>
        </div>

        <!-- Total Workouts -->
        <div class="stat-tile">
          <p class="stat-label">جلسات تکمیل شده</p>
          <h3 id="stat-total-workouts" class="stat-value">۰ جلسه</h3>
        </div>

        <!-- Total Volume Tonnage -->
        <div class="stat-tile">
          <p class="stat-label">حجم کل جابجایی</p>
          <h3 id="stat-total-volume" class="stat-value">۰ تن</h3>
        </div>

        <!-- PRs Count -->
        <div class="stat-tile">
          <p class="stat-label">رکوردهای شخصی (PR)</p>
          <h3 id="stat-prs-count" class="stat-value">۰ حرکت</h3>
        </div>
      </div>

      <!-- Work Progress & Quick Start Programs Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <!-- Start Program Quick-Launcher -->
        <div class="lg:col-span-1 card-glass p-5 flex flex-col justify-between space-y-4">
          <div>
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold text-white flex items-center gap-2">
                <i data-lucide="play-circle" class="w-4 h-4 text-accent"></i>
                <span>برنامه‌های من</span>
              </h3>
              <button onclick="switchTab('movements')" class="link-btn">طراحی برنامه</button>
            </div>
            
            <div id="dash-routines-list" class="space-y-2.5">
              <!-- Loaded via JS -->
            </div>
          </div>

          <button onclick="switchTab('movements')" class="chth-btn chth-btn--dashed chth-btn--md w-full">
            <i data-lucide="plus" class="w-4 h-4"></i>
            <span>طراحی برنامه جدید</span>
          </button>
        </div>

        <!-- Dashboard Progress Bar & Calendar Hub (Weekly / Monthly / 3-Month) -->
        <div class="lg:col-span-2 card-glass p-5 space-y-4">
          
          <!-- Header with View Mode Switcher -->
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-[color:var(--line)]">
            <div class="flex items-center gap-2.5">
              <div class="icon-box icon-box-emerald w-8 h-8">
                <i data-lucide="calendar" class="w-4 h-4 text-accent"></i>
              </div>
              <div>
                <h3 class="text-sm font-bold text-white">پیشرفت</h3>
              </div>
            </div>

            <!-- View Switcher Tabs: Weekly, Monthly, 3 Months -->
            <div class="chth-seg self-start sm:self-auto" role="tablist" aria-label="بازه زمانی" data-chth-seg><span class="chth-seg__thumb" aria-hidden="true"></span>
              <button onclick="switchCalendarView('weekly')" id="cal-btn-weekly" role="tab" class="chth-seg__item is-active">هفتگی</button>
              <button onclick="switchCalendarView('monthly')" id="cal-btn-monthly" role="tab" class="chth-seg__item">ماهانه</button>
              <button onclick="switchCalendarView('3month')" id="cal-btn-3month" role="tab" class="chth-seg__item">۳ ماهه</button>
            </div>
          </div>

          <!-- Dynamic Goal Progress Bar & Metrics -->
          <div class="well-sunken p-3 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span id="cal-progress-label" class="text-zinc-300 font-medium">پیشرفت هدف هفتگی</span>
              <span id="cal-progress-percent" class="text-accent font-mono font-bold">۰٪</span>
            </div>
            <div class="progress-track">
              <div id="cal-progress-bar" class="progress-bar-emerald" style="width: 0%"></div>
            </div>
            <div class="flex items-center justify-between text-10 text-zinc-400">
              <span id="cal-progress-details">۰ از ۴ جلسه تمرین انجام شده</span>
              <span id="cal-period-volume">حجم: ۰ کیلوگرم</span>
            </div>
          </div>

          <!-- Calendar Display Container -->
          <div id="cal-view-container" class="min-h-[100px]">
            <!-- Injected via JS based on selected view (Weekly/Monthly/3Month) -->
          </div>

          <!-- Volume Progression Chart for Current View -->
          <div class="pt-3 divider-top space-y-2">
            <div class="flex items-center justify-between">
              <h4 class="text-xs font-bold text-zinc-300 flex items-center gap-1.5">
                <i data-lucide="trending-up" class="w-3.5 h-3.5 text-accent"></i>
                <span id="chart-timeframe-title">نمودار حجم تمرینی ۷ روز اخیر</span>
              </h4>
            </div>
            <div class="h-44 w-full relative">
              <canvas id="volumeChart"></canvas>
            </div>
          </div>

        </div>
      </div>

      <!-- Recent Completed Workouts Preview -->
      <div class="card-glass p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <i data-lucide="calendar" class="w-4 h-4 text-accent"></i>
            <span>جلسات اخیر</span>
          </h3>
          <button onclick="switchTab('history')" class="link-btn">همه</button>
        </div>

        <div id="dash-recent-workouts" class="space-y-3">
          <!-- Populated via JS -->
        </div>
      </div>
    </section>

    <!-- ======================================================= -->
    <!-- TAB 2: HISTORY & PRs                                    -->
    <!-- ======================================================= -->
    <section id="tab-history" class="tab-content hidden space-y-6">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-black text-white">تاریخچه</h2>
      </div>

      <div id="history-auth-view" class="space-y-6">
        <!-- Training analytics: one range filter scopes the KPIs and both charts -->
        <div id="history-analytics" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h3 class="text-sm font-bold text-white flex items-center gap-2">
              <i data-lucide="bar-chart-3" class="w-4 h-4 text-accent"></i>
              <span>آمار تمرین</span>
            </h3>
            <div class="chth-seg" role="tablist" aria-label="بازه زمانی" data-chth-seg><span class="chth-seg__thumb" aria-hidden="true"></span>
              <button type="button" id="hist-range-30" role="tab" aria-selected="true" onclick="setHistoryRange(30)" class="chth-seg__item is-active">۳۰ روز</button>
              <button type="button" id="hist-range-90" role="tab" aria-selected="false" onclick="setHistoryRange(90)" class="chth-seg__item">۹۰ روز</button>
              <button type="button" id="hist-range-365" role="tab" aria-selected="false" onclick="setHistoryRange(365)" class="chth-seg__item">۱ سال</button>
            </div>
          </div>

          <div id="hist-kpis" class="grid grid-cols-2 lg:grid-cols-4 gap-3"></div>

          <div class="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div class="viz-card card-glass p-5 space-y-4 lg:col-span-3">
              <div>
                <h3 class="text-sm font-bold text-white">حجم تمرین</h3>
                <p id="hist-volume-sub" class="text-12 text-zinc-400">کیلوگرم در هر هفته</p>
              </div>
              <div id="hist-volume-chart"></div>
              <details class="viz-table-wrap">
                <summary>نمایش جدول</summary>
                <div id="hist-volume-table"></div>
              </details>
              <div class="viz-tip" role="tooltip"></div>
            </div>

            <div class="viz-card card-glass p-5 space-y-4 lg:col-span-2">
              <div>
                <h3 class="text-sm font-bold text-white">ست‌ها بر اساس عضله</h3>
                <p class="text-12 text-zinc-400">تعداد ست ثبت‌شده</p>
              </div>
              <div id="hist-muscle-chart"></div>
              <details class="viz-table-wrap">
                <summary>نمایش جدول</summary>
                <div id="hist-muscle-table"></div>
              </details>
              <div class="viz-tip" role="tooltip"></div>
            </div>
          </div>

          <div class="viz-card card-glass p-5 space-y-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 class="text-sm font-bold text-white">وضعیت ریکاوری عضلات</h3>
                <p class="text-12 text-zinc-400">بر اساس آخرین جلسه هر عضله در ۲۸ روز اخیر</p>
              </div>
              <div class="bm-legend">
                <span><i style="background: var(--danger)"></i>خسته</span>
                <span><i style="background: var(--gold)"></i>در حال ریکاوری</span>
                <span><i style="background: var(--done)"></i>آماده</span>
                <span><i style="background: var(--steel)"></i>بی‌تمرین (+۱۴ روز)</span>
                <span><i style="background: var(--surface-3)"></i>بدون سابقه</span>
              </div>
            </div>
            <div id="hist-bodymap" class="max-w-md mx-auto"></div>
            <details class="viz-table-wrap">
              <summary>نمایش جدول</summary>
              <div id="hist-bodymap-table"></div>
            </details>
            <div class="viz-tip" role="tooltip"></div>
          </div>
        </div>

        <!-- PR Trophies Showcase -->
        <div class="space-y-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <i data-lucide="trophy" class="w-4 h-4 text-accent"></i>
            <span>رکوردهای شخصی</span>
          </h3>
          <div id="prs-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            ${cardSkeletons(3, '4.75rem')}
          </div>
        </div>

        <!-- Full Workout Logs Timeline -->
        <div class="card-glass p-5 space-y-4">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <i data-lucide="calendar-check" class="w-4 h-4 text-accent"></i>
            <span>جلسات ثبت‌شده</span>
          </h3>
          <div id="full-history-list" class="space-y-4">
            ${cardSkeletons(3, '7rem')}
          </div>
        </div>
      </div>

      <!-- Guest Prompt -->
      <div id="history-guest-view" class="hidden card-glass p-10 text-center space-y-5 max-w-lg mx-auto my-12">
        <div class="icon-box icon-box-emerald w-14 h-14 mx-auto">
          <i data-lucide="lock" class="w-7 h-7"></i>
        </div>
        <div>
          <h3 class="text-base font-black text-white">برای مشاهده تاریخچه وارد شوید</h3>
          <p class="text-xs text-zinc-400 mt-1">با ورود به حساب CHTH، سوابق و رکوردهای شما ذخیره می‌شوند.</p>
        </div>
        <div class="pt-2 flex justify-center">
          <a href="/api/auth/login" class="chth-btn chth-btn--primary chth-btn--lg">
            <i data-lucide="log-in" class="w-4 h-4"></i>
            <span>ورود با حساب CHTH</span>
          </a>
        </div>
      </div>
    </section>

    <!-- ======================================================= -->
    <!-- TAB 3: MOVEMENTS & INLINE PROGRAM BUILDER               -->
    <!-- ======================================================= -->
    <section id="tab-movements" class="tab-content hidden space-y-8">
      
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-black text-white">حرکات</h2>
      </div>

      <!-- ================= SAME-PAGE INLINE PROGRAM BUILDER ================= -->
      <div id="inline-program-builder-card" class="card-glass p-5 space-y-4 card-accent">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-[color:var(--line)]">
          <div class="flex items-center gap-2.5">
            <div class="icon-box icon-box-emerald w-9 h-9">
              <i data-lucide="clipboard-list" class="w-5 h-5"></i>
            </div>
            <div>
              <h3 id="builder-heading" class="text-sm font-bold text-white">طراحی برنامه</h3>
            </div>
          </div>
          
          <div class="flex items-center gap-2">
            <span id="builder-count-badge" class="chth-badge chth-badge--accent">۰ حرکت انتخاب شده</span>
            <button onclick="clearDraftProgram()" class="chth-btn chth-btn--ghost chth-btn--sm">
              <i data-lucide="eraser"></i>
              <span>پاکسازی</span>
            </button>
          </div>
        </div>

        <!-- Program Title & Description Input Form -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label class="chth-field__label">نام برنامه تمرینی *</label>
            <input type="text" id="inline-routine-title" maxlength="${TEXT_LIMITS.title}" placeholder="مثلاً: بالا تنه قدرتی" class="chth-input">
          </div>
          <div>
            <label class="chth-field__label">توضیحات یا هدف برنامه (اختیاری)</label>
            <input type="text" id="inline-routine-desc" maxlength="${TEXT_LIMITS.description}" placeholder="مثلاً: برنامه ۴ روزه برای افزایش حجم سینه و بازو" class="chth-input">
          </div>
        </div>

        <!-- Selected Exercises List in Same-Page Builder -->
        <div id="inline-draft-exercises-list" class="space-y-2.5 pt-1">
          <div id="inline-empty-hint" class="chth-empty chth-empty--compact">
            <p class="chth-empty__title">هنوز حرکتی اضافه نشده</p>
            <p class="chth-empty__text">از فهرست حرکات، حرکت‌ها را به برنامه اضافه کن.</p>
          </div>
        </div>

        <!-- Builder Actions -->
        <div id="inline-builder-actions" class="hidden pt-2 divider-top flex items-center justify-between">
          <button id="builder-cancel-edit" onclick="cancelRoutineEdit()" class="chth-btn chth-btn--ghost chth-btn--md hidden">
            <i data-lucide="x" class="w-4 h-4"></i>
            <span>انصراف از ویرایش</span>
          </button>
          <span id="builder-actions-spacer"></span>
          <button onclick="saveInlineProgram()" class="chth-btn chth-btn--primary chth-btn--md">
            <i data-lucide="check" class="w-4 h-4"></i>
            <span id="builder-save-label">ذخیره برنامه</span>
          </button>
        </div>
      </div>

      <!-- SECTION A: SAVED WORKOUT PROGRAMS -->
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <i data-lucide="folder-check" class="w-4 h-4 text-accent"></i>
            <span>برنامه‌های تمرینی من</span>
          </h3>
        </div>

        <div id="routines-grid" class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Populated via JS -->
        </div>
      </div>

      <!-- SECTION B: MOVEMENTS & GIF LIBRARY -->
      <div class="space-y-4 pt-4 divider-top">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <i data-lucide="flame" class="w-4 h-4 text-accent"></i>
            <span>بانک حرکات</span>
          </h3>
        </div>

        <!-- Search & Filter Controls -->
        <div class="card-glass p-4 space-y-3">
          <div class="input-icon">
            <i data-lucide="search"></i>
            <input 
              type="text" 
              id="exercise-search-input" 
              oninput="handleExerciseSearch()" 
              placeholder="مثلاً: پرس سینه، اسکوات، زیربغل..." 
              class="chth-input"
            >
          </div>

          <!-- Muscle & Tool (Equipment) Selectors in One Line -->
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label for="muscle-filter-select" class="chth-field__label">عضله</label>
              <select 
                id="muscle-filter-select" 
                onchange="setMuscleFilter(this.value)" 
                class="chth-select cursor-pointer"
              >
                <option value="all">همه عضلات</option>
                <option value="chest">سینه</option>
                <option value="back">پشت و زیربغل</option>
                <option value="legs">پا و ساق</option>
                <option value="shoulders">سرشانه و کول</option>
                <option value="arms">بازو و ساعد</option>
                <option value="core">شکم و میان‌تنه</option>
              </select>
            </div>

            <div>
              <label for="equipment-filter-select" class="chth-field__label">تجهیزات</label>
              <select 
                id="equipment-filter-select" 
                onchange="setEquipmentFilter(this.value)" 
                class="chth-select cursor-pointer"
              >
                <option value="all">همه ابزارها</option>
                <option value="barbell">هالتر</option>
                <option value="dumbbell">دمبل</option>
                <option value="cable">سیم‌کش</option>
                <option value="bodyweight">وزن بدن</option>
                <option value="machine">دستگاه بدنسازی</option>
                <option value="other">سایر</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Exercise Cards Grid -->
        <div id="exercises-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <!-- Populated via JS with GIFs -->
        </div>
      </div>
    </section>

    <!-- ======================================================= -->
    <!-- TAB: WEEKLY PLANNER                                     -->
    <!-- ======================================================= -->
    ${renderWeeklyPlanSection()}

    <!-- ======================================================= -->
    <!-- TAB 4: SUGGESTIONS, TIPS & PRESET WORKOUTS              -->
    <!-- ======================================================= -->
    <section id="tab-presets" class="tab-content hidden space-y-6">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-black text-white">پیشنهادها و برنامه‌های آماده</h2>
      </div>

      ${renderSmartSuggestionsSection()}

      ${renderPreloadedPresetsExplorer()}
    </section>

    <!-- ======================================================= -->
    <!-- TAB 5: SIMPLIFIED PROFILE & GOALS                       -->
    <!-- ======================================================= -->
    <section id="tab-profile" class="tab-content hidden max-w-4xl mx-auto space-y-5">
      
      <!-- Profile Header & Quick Stats (Same Line) -->
      <div class="card-glass p-3.5 sm:p-5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div class="flex items-center gap-2.5 sm:gap-3.5 min-w-[10rem] flex-1">
          <span id="prof-header-avatar" class="prof-avatar shrink-0"><span class="chth-avatar" aria-hidden="true"><span class="chth-avatar__initials">?</span></span></span>
          <div class="min-w-0">
            <h2 id="prof-header-name" class="text-xs sm:text-base font-black text-white truncate">پروفایل کاربری</h2>
            <p id="prof-header-email" class="text-10 sm:text-xs text-accent font-mono truncate hidden sm:block"></p>
          </div>
        </div>

        <!-- Metric KPI Cards (Always in Same Line as Avatar) -->
        <div class="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div class="metric-pill text-center">
            <p class="text-10 sm:text-10 text-zinc-400 whitespace-nowrap">وزن فعلی</p>
            <h4 id="prof-disp-weight" class="text-xs sm:text-sm font-black text-white font-mono mt-0.5 whitespace-nowrap">--</h4>
          </div>
          <div class="metric-pill text-center">
            <p class="text-10 sm:text-10 text-zinc-400 whitespace-nowrap">وزن هدف</p>
            <h4 id="prof-disp-target" class="text-xs sm:text-sm font-black text-accent font-mono mt-0.5 whitespace-nowrap">--</h4>
          </div>
          <div class="metric-pill text-center">
            <p class="text-10 sm:text-10 text-zinc-400 whitespace-nowrap">شاخص BMI</p>
            <h4 id="prof-disp-bmi" class="text-xs sm:text-sm font-black text-accent font-mono mt-0.5 whitespace-nowrap">--</h4>
          </div>
        </div>
      </div>

${renderInstallCard()}

${renderNotifyCard()}

${renderAgentsCard()}

      <!-- Guest Cloud Sync Banner -->
      <div id="profile-guest-sync-banner" class="hidden card-glass p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 card-accent">
        <div class="flex items-center gap-3">
          <div class="icon-box icon-box-emerald w-9 h-9 shrink-0">
            <i data-lucide="cloud" class="w-4 h-4 text-accent"></i>
          </div>
          <div>
            <h4 class="text-xs font-bold text-white">حالت آفلاین (مهمان)</h4>
            <p class="text-12 text-zinc-400">برای همگام‌سازی وارد شوید.</p>
          </div>
        </div>
        <a href="/api/auth/login" class="chth-btn chth-btn--primary chth-btn--sm whitespace-nowrap shrink-0">
          <i data-lucide="log-in" class="w-3.5 h-3.5"></i>
          <span>ورود با CHTH</span>
        </a>
      </div>

      ${renderProfileSuggestionsBanner()}

      <!-- Appearance: theme, accent, text size, corners, motion. Saved per device. -->
      <div class="card-glass p-4 sm:p-5 space-y-3.5">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="icon-box icon-box-emerald w-8 h-8 shrink-0">
              <i data-lucide="palette" class="w-4 h-4"></i>
            </div>
            <h3 class="text-xs sm:text-sm font-bold text-white">ظاهر</h3>
          </div>
          <button type="button" onclick="resetPrefs()" class="link-btn">
            <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
            <span>پیش‌فرض</span>
          </button>
        </div>

        <div class="flex items-center justify-between">
          <span class="pref-label">پوسته</span>
          <span id="theme-active-label" class="chth-badge chth-badge--accent">تاریک</span>
        </div>
        <div class="grid grid-cols-3 gap-2.5">
          <button type="button" onclick="setTheme('dark')" id="theme-opt-dark" class="theme-option-btn option-card">
            <i data-lucide="moon" class="w-5 h-5"></i>
            <span class="font-semibold">تاریک</span>
          </button>

          <button type="button" onclick="setTheme('light')" id="theme-opt-light" class="theme-option-btn option-card">
            <i data-lucide="sun" class="w-5 h-5"></i>
            <span class="font-semibold">روشن</span>
          </button>

          <button type="button" onclick="setTheme('system')" id="theme-opt-system" class="theme-option-btn option-card">
            <i data-lucide="laptop" class="w-5 h-5"></i>
            <span class="font-semibold">سیستم</span>
          </button>
        </div>

        <div class="pref-row">
          <span class="pref-label">رنگ اصلی</span>
          <span id="accent-active-label" class="pref-hint">${ACCENTS[0].name}</span>
          <div class="swatch-row w-full" role="radiogroup" aria-label="رنگ اصلی">
            ${ACCENTS.map(a => `
            <button type="button" role="radio" aria-checked="false" aria-label="${a.name}" data-chth-tip="${a.name}"
              data-swatch="${a.id}" onclick="setPref('accent', '${a.id}')" class="swatch">
              <i data-lucide="check"></i>
            </button>`).join('')}
          </div>
          <p class="pref-hint w-full">رنگ دکمه‌ها و نشان مرورگر در همه صفحه‌ها هماهنگ می‌شود.</p>
        </div>

        <div class="pref-row">
          <span class="pref-label">اندازه متن</span>
          <div class="chth-seg" role="radiogroup" aria-label="اندازه متن" data-chth-seg><span class="chth-seg__thumb" aria-hidden="true"></span>
            <button type="button" role="radio" data-pref="text" data-value="sm" onclick="setPref('text', 'sm')" class="chth-seg__item text-xs">کوچک</button>
            <button type="button" role="radio" data-pref="text" data-value="md" onclick="setPref('text', 'md')" class="chth-seg__item">معمولی</button>
            <button type="button" role="radio" data-pref="text" data-value="lg" onclick="setPref('text', 'lg')" class="chth-seg__item text-14">بزرگ</button>
            <button type="button" role="radio" data-pref="text" data-value="xl" onclick="setPref('text', 'xl')" class="chth-seg__item text-base">خیلی بزرگ</button>
          </div>
        </div>

        <div class="pref-row">
          <span class="pref-label">گوشه‌ها</span>
          <div class="chth-seg" role="radiogroup" aria-label="گوشه‌ها" data-chth-seg><span class="chth-seg__thumb" aria-hidden="true"></span>
            <button type="button" role="radio" data-pref="radius" data-value="sharp" onclick="setPref('radius', 'sharp')" class="chth-seg__item">تیز</button>
            <button type="button" role="radio" data-pref="radius" data-value="md" onclick="setPref('radius', 'md')" class="chth-seg__item">معمولی</button>
            <button type="button" role="radio" data-pref="radius" data-value="round" onclick="setPref('radius', 'round')" class="chth-seg__item">گرد</button>
          </div>
        </div>

        <div class="pref-row">
          <div>
            <p class="pref-label">کاهش حرکت</p>
            <p class="pref-hint">انیمیشن‌های جابه‌جایی حذف می‌شوند</p>
          </div>
          <label class="chth-switch" data-chth-tip="کاهش حرکت">
            <input type="checkbox" role="switch" class="chth-switch__input" id="pref-motion" aria-label="کاهش حرکت" onchange="setPref('motion', this.checked ? 'reduce' : 'full')">
            <span class="chth-switch__track" aria-hidden="true"><span class="chth-switch__thumb"></span></span>
          </label>
        </div>
      </div>

      <!-- Main Profile & Goals Card -->
      <div class="card-glass p-4 sm:p-6 space-y-4">
        <div class="flex items-center justify-between border-b pb-3 border-[color:var(--line)]">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <i data-lucide="target" class="w-4 h-4 text-accent"></i>
            <span>مشخصات و اهداف</span>
          </h3>
        </div>

        <form id="profile-info-form" onsubmit="event.preventDefault(); saveProfileData();" class="space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label class="chth-field__label">قد (سانتی‌متر)</label>
              <input type="number" id="prof-height" min="100" max="250" placeholder="مثلاً: ۱۷۸" class="chth-input font-mono">
            </div>

            <div>
              <label class="chth-field__label">وزن فعلی (کیلوگرم)</label>
              <input type="number" step="0.1" id="prof-weight" min="30" max="250" placeholder="مثلاً: ۷۸" class="chth-input font-mono">
            </div>

            <div>
              <label class="chth-field__label">وزن هدف (کیلوگرم)</label>
              <input type="number" step="0.1" id="prof-target-weight" min="30" max="250" placeholder="مثلاً: ۸۲" class="chth-input font-mono">
            </div>

            <div>
              <label class="chth-field__label">هدف اصلی فیتنس</label>
              <select id="prof-goal" class="chth-select">
                <option value="hypertrophy">هایپرتروفی و عضله‌سازی</option>
                <option value="fat_loss">چربی‌سوزی و کاهش وزن</option>
                <option value="strength">افزایش رکورد و قدرت</option>
                <option value="endurance">استقامت و چابکی</option>
                <option value="general_health">سلامتی و تناسب اندام</option>
              </select>
            </div>

            <div>
              <label class="chth-field__label">تعداد جلسات تمرین در هفته</label>
              <select id="prof-weekly-workouts" class="chth-select">
                <option value="2">۲ جلسه در هفته</option>
                <option value="3">۳ جلسه در هفته</option>
                <option value="4" selected>۴ جلسه در هفته</option>
                <option value="5">۵ جلسه در هفته</option>
                <option value="6">۶ جلسه در هفته</option>
              </select>
            </div>

            <div>
              <label class="chth-field__label">سطح تجربه</label>
              <select id="prof-level" class="chth-select">
                <option value="beginner">مبتدی (زیر ۱ سال)</option>
                <option value="intermediate">متوسط (۱ تا ۳ سال)</option>
                <option value="advanced">پیشرفته (بیش از ۳ سال)</option>
              </select>
            </div>
          </div>

          <!-- Subtle Extra Fields -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 divider-top">
            <div>
              <label class="chth-field__label">سن (سال)</label>
              <input type="number" id="prof-age" min="10" max="100" placeholder="مثلاً: ۲۵" class="chth-input font-mono">
            </div>

            <div>
              <label class="chth-field__label">جنسیت</label>
              <select id="prof-gender" class="chth-select">
                <option value="male">مرد</option>
                <option value="female">زن</option>
                <option value="other">سایر</option>
              </select>
            </div>
          </div>

          <div class="pt-3 divider-top flex justify-end">
            <button type="submit" class="chth-btn chth-btn--primary chth-btn--md">
              <i data-lucide="check" class="w-4 h-4"></i>
              <span>ذخیره تغییرات</span>
            </button>
          </div>
        </form>
      </div>

      <!-- The CHTH footer (filled in per language by finishPage); the language menu is in the top bars -->
      <!--chth-footer-->

    </section>

  </main>

  <!-- Mobile Bottom Navigation Bar -->
  ${renderMobileBottomNav()}
  </div>

  <!-- ================= JAVASCRIPT APPLICATION CORE ================= -->
  <script>
    // Configure Chart.js global defaults
    if (typeof Chart !== 'undefined') {
      Chart.defaults.font.family = "'Vazirmatn', system-ui, sans-serif";
    }

    // --- Global State ---
    let currentUser = null;
    let currentProfile = null;
    let exercisesCache = [];
    let activeSession = null;
    let activeTimerInterval = null;
    let restTimerInterval = null;
    let restRemainingSeconds = 60;
    let restTotalSeconds = 60;
    let currentMuscleFilter = 'all';
    let currentEquipmentFilter = 'all';
    let draftProgramExercises = []; // Inline program draft items
    let editingRoutineId = null; // Set while the builder holds a saved routine being edited
    let volumeChartInstance = null;
    let currentSelectedExerciseId = null;
    let currentSharedRoutine = null;
    let activeDialogResolve = null;
    let sessionPlannedExercises = []; // Planned to-do movements for active session

    const GOAL_TRANSLATIONS = {
      'hypertrophy': 'هایپرتروفی و عضله‌سازی',
      'fat_loss': 'چربی‌سوزی و کات',
      'strength': 'افزایش رکورد و قدرت',
      'endurance': 'استقامت و چابکی',
      'general_health': 'سلامتی عمومی'
    };

    // --- Toasts: the shared CHTH toast (kit shell); 'error' is the kit's 'danger' ---
    function showNotification(message, type = 'success') {
      const kind = type === 'error' ? 'danger' : (['success', 'warning', 'info'].includes(type) ? type : 'success');
      if (window.chthToast) window.chthToast[kind](message);
    }

    function showToast(message, type = 'success') {
      showNotification(message, type);
    }

    // --- Dialogs: the CHTH kit's <dialog> (components.ts kitDialog), a sheet on phones ---
    // The kit animates them, traps focus, closes them on Escape, the backdrop or a drag down, and
    // locks the page's scroll while one is open. onClose runs however the dialog closes, once
    // per close; the page's own close functions are safe to call from it.
    function openKitDialog(id, onClose) {
      const dlg = document.getElementById(id);
      if (!dlg) return;
      if (onClose && !dlg.chthOnClose) {
        dlg.chthOnClose = true;
        dlg.addEventListener('close', onClose);
      }
      if (window.chthUi) window.chthUi.openDialog(dlg);
      else if (!dlg.open) dlg.showModal();
    }

    function closeKitDialog(id) {
      const dlg = document.getElementById(id);
      if (!dlg || !dlg.open) return;
      if (window.chthUi) window.chthUi.closeDialog(dlg);
      else dlg.close();
    }

    function isKitDialogOpen(id) {
      const dlg = document.getElementById(id);
      return !!(dlg && dlg.open && !dlg.chthClosing);
    }

    // --- Modular Dialogue Box Engine ---
    function showConfirmDialog(options) {
      return new Promise((resolve) => {
        activeDialogResolve = resolve;
        const titleEl = document.getElementById('dialog-title');
        const msgEl = document.getElementById('dialog-message');
        const confirmBtn = document.getElementById('dialog-confirm-btn');
        const cancelBtn = document.getElementById('dialog-cancel-btn');
        const iconContainer = document.getElementById('dialog-icon-container');
        const iconEl = document.getElementById('dialog-icon');
        const inputWrap = document.getElementById('dialog-input-wrap');

        titleEl.innerText = options.title || 'پیام سیستم';
        msgEl.innerText = options.message || '';
        confirmBtn.innerHTML = '<span>' + (options.confirmText || 'تایید') + '</span>';
        cancelBtn.innerText = options.cancelText || 'انصراف';

        inputWrap.classList.add('hidden');

        if (options.isAlertOnly) {
          cancelBtn.classList.add('hidden');
        } else {
          cancelBtn.classList.remove('hidden');
        }

        const color = options.color || 'emerald';
        if (color === 'rose') {
          iconContainer.className = 'icon-box icon-box-rose w-11 h-11 shrink-0';
          confirmBtn.className = 'chth-btn chth-btn--danger chth-btn--md';
          iconEl.setAttribute('data-lucide', options.icon || 'trash-2');
        } else if (color === 'amber') {
          iconContainer.className = 'icon-box icon-box-gold w-11 h-11 shrink-0';
          confirmBtn.className = 'chth-btn chth-btn--primary chth-btn--md';
          iconEl.setAttribute('data-lucide', options.icon || 'alert-triangle');
        } else if (color === 'purple') {
          iconContainer.className = 'icon-box icon-box-cyan w-11 h-11 shrink-0';
          confirmBtn.className = 'chth-btn chth-btn--primary chth-btn--md';
          iconEl.setAttribute('data-lucide', options.icon || 'share-2');
        } else {
          iconContainer.className = 'icon-box icon-box-emerald w-11 h-11 shrink-0';
          confirmBtn.className = 'chth-btn chth-btn--primary chth-btn--md';
          iconEl.setAttribute('data-lucide', options.icon || 'check-circle-2');
        }

        lucide.createIcons();
        // ×, Escape or the backdrop: the same as cancel
        openKitDialog('custom-dialog-modal', function() { if (activeDialogResolve) handleDialogClose(false); });
      });
    }

    function handleDialogClose(confirmed) {
      closeKitDialog('custom-dialog-modal');
      if (activeDialogResolve) {
        activeDialogResolve(confirmed);
        activeDialogResolve = null;
      }
    }

    function playChime() {
      try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.6);
      } catch (e) {}
    }

    function toPersianDigits(num) {
      if (num === null || num === undefined) return '';
      const persianNumbers = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
      return num.toString().replace(/\\d/g, x => persianNumbers[parseInt(x)]);
    }

    // User and library text goes into innerHTML templates, so it is escaped once, here.
    // --- Empty states: the CHTH kit's (chth-kit/ui.js emptyStateHtml), with a Lucide icon ---
    // o: { title, text?, icon?: lucide name, action?: { label, onclick }, compact?, className? }
    function kitEmpty(o) {
      return '<div class="chth-empty' + (o.compact ? ' chth-empty--compact' : '') + (o.className ? ' ' + o.className : '') + '">'
        + (o.icon ? '<div class="chth-empty__icon" aria-hidden="true"><i data-lucide="' + o.icon + '"></i></div>' : '')
        + '<p class="chth-empty__title">' + escapeHtml(o.title) + '</p>'
        + (o.text ? '<p class="chth-empty__text">' + escapeHtml(o.text) + '</p>' : '')
        + (o.action ? '<button type="button" class="chth-empty__action" onclick="' + o.action.onclick + '">' + escapeHtml(o.action.label) + '</button>' : '')
        + '</div>';
    }

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }
    // Text people type can start in either script; <bdi> lets it pick its own direction
    // without flipping the card's RTL alignment.
    function userText(value) {
      return '<bdi>' + escapeHtml(value) + '</bdi>';
    }
    // Weights and volumes: grouped, at most one decimal, never float noise (91٬218٫5)
    function formatKg(value) {
      const n = Number(value);
      return Number.isFinite(n) ? n.toLocaleString('fa-IR', { maximumFractionDigits: 1 }) : '۰';
    }

    // --- Theme Engine (Dark / Light / System Mode) ---
    function initTheme() {
      const stored = localStorage.getItem('jesm_theme') || localStorage.getItem('chth_theme') || 'dark';
      applyPrefs(getPrefs());
      applyTheme(stored, false);
      
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (localStorage.getItem('jesm_theme') === 'system') {
          applyTheme('system', false);
        }
      });
    }

    // Color swaps fade the old page into the new one as a single snapshot. Unlike a
    // transition on every element, it leaves their own motion alone (a toast that
    // enters at the same moment) and covers what CSS colors don't (the chart canvas).
    // Browsers without View Transitions swap instantly.
    function crossfade(update) {
      if (document.startViewTransition) document.startViewTransition(update);
      else update();
    }

    // The shared CHTH theme toggle (kit shell) paints through this engine, inside its own transition.
    window.chthApplyTheme = function (mode) { applyTheme(mode, true, false); };

    function applyTheme(mode, save = true, fade = true) {
      const root = document.documentElement;

      let isDark = true;
      if (mode === 'light') {
        isDark = false;
      } else if (mode === 'dark') {
        isDark = true;
      } else if (mode === 'system') {
        isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }

      if (save) {
        localStorage.setItem('jesm_theme', mode);
        if (mode !== 'system') localStorage.setItem('chth_theme', mode);
      }

      const swap = () => {
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
        updateThemeUI(mode, isDark);
        updateChartTheme(isDark);
        lucide.createIcons();
      };
      // Page load and picking "system" while it already matches change nothing to fade
      root.setAttribute('data-theme', isDark ? 'dark' : 'light');
      if (!fade || root.classList.contains('dark') === isDark) swap();
      else crossfade(swap);
    }

    function toggleTheme() {
      const isCurrentlyDark = document.documentElement.classList.contains('dark');
      const nextMode = isCurrentlyDark ? 'light' : 'dark';
      applyTheme(nextMode, true);
    }

    function setTheme(mode) {
      applyTheme(mode, true);
    }

    function updateThemeUI(mode, isDark) {
      ['dark', 'light', 'system'].forEach(m => {
        const btn = document.getElementById('theme-opt-' + m);
        if (btn) {
          if (m === mode) {
            btn.classList.add('active');
          } else {
            btn.classList.remove('active');
          }
        }
      });

      const label = document.getElementById('theme-active-label');
      if (label) {
        const names = { dark: 'تاریک', light: 'روشن', system: 'سیستم (' + (isDark ? 'تاریک' : 'روشن') + ')' };
        label.innerText = names[mode] || 'تاریک';
      }
    }

    // --- Appearance preferences (accent, text size, corners, motion) ---
    // Applied as data-* attributes on <html>; theme.ts owns what each value looks like.
    const DEFAULT_PREFS = ${JSON.stringify(DEFAULT_PREFS)};
    const ACCENT_NAMES = ${JSON.stringify(Object.fromEntries(ACCENTS.map(a => [a.id, a.name])))};

    function getPrefs() {
      try {
        return Object.assign({}, DEFAULT_PREFS, JSON.parse(localStorage.getItem('jesm_prefs') || '{}'));
      } catch (e) {
        return Object.assign({}, DEFAULT_PREFS);
      }
    }

    function applyPrefs(prefs) {
      const root = document.documentElement;
      Object.keys(DEFAULT_PREFS).forEach(k => {
        if (prefs[k] && prefs[k] !== DEFAULT_PREFS[k]) root.setAttribute('data-' + k, prefs[k]);
        else root.removeAttribute('data-' + k);
      });
      updatePrefsUI(prefs);
    }

    function setPref(key, value) {
      const prefs = getPrefs();
      if (prefs[key] === value) return;
      prefs[key] = value;
      try { localStorage.setItem('jesm_prefs', JSON.stringify(prefs)); } catch (e) {}

      // Color swaps crossfade; size and shape changes snap, since they reflow the page
      if (key === 'accent') {
        crossfade(() => {
          applyPrefs(prefs);
          updateChartTheme(document.documentElement.classList.contains('dark'));
        });
      } else {
        applyPrefs(prefs);
      }
    }

    function resetPrefs() {
      try { localStorage.removeItem('jesm_prefs'); } catch (e) {}
      applyPrefs(getPrefs());
      applyTheme('dark', true);
      showNotification('ظاهر به حالت پیش‌فرض برگشت', 'success');
    }

    function updatePrefsUI(prefs) {
      document.querySelectorAll('[data-swatch]').forEach(btn => {
        const on = btn.getAttribute('data-swatch') === prefs.accent;
        btn.classList.toggle('is-selected', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      document.querySelectorAll('[data-pref]').forEach(btn => {
        const on = prefs[btn.getAttribute('data-pref')] === btn.getAttribute('data-value');
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      const label = document.getElementById('accent-active-label');
      if (label) label.innerText = ACCENT_NAMES[prefs.accent] || '';
      const motion = document.getElementById('pref-motion');
      if (motion) motion.checked = prefs.motion === 'reduce';
    }

    // Canvas can't read CSS variables, so charts resolve the tokens at draw time
    function chartColors() {
      const css = getComputedStyle(document.documentElement);
      const accent = css.getPropertyValue('--accent').trim() || '#D4D4D8';
      const isDark = document.documentElement.classList.contains('dark');
      const n = parseInt(accent.slice(1), 16);
      return {
        line: accent,
        fill: 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + (isDark ? 0.12 : 0.08) + ')',
        grid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(16,17,19,0.07)',
        tick: css.getPropertyValue('--text-3').trim()
      };
    }

    function updateChartTheme(isDark) {
      if (!volumeChartInstance) return;
      const c = chartColors();
      const gridColor = c.grid;
      const tickColor = c.tick;
      const ds = volumeChartInstance.data && volumeChartInstance.data.datasets && volumeChartInstance.data.datasets[0];
      if (ds) {
        ds.borderColor = c.line;
        ds.pointBackgroundColor = c.line;
        ds.backgroundColor = c.fill;
      }
      if (volumeChartInstance.options && volumeChartInstance.options.scales) {
        if (volumeChartInstance.options.scales.x) {
          volumeChartInstance.options.scales.x.grid.color = gridColor;
          volumeChartInstance.options.scales.x.ticks.color = tickColor;
        }
        if (volumeChartInstance.options.scales.y) {
          volumeChartInstance.options.scales.y.grid.color = gridColor;
          volumeChartInstance.options.scales.y.ticks.color = tickColor;
        }
      }
      volumeChartInstance.update('none');
    }

    // --- App Initialization ---
    document.addEventListener('DOMContentLoaded', async () => {
      initTheme();
      lucide.createIcons();
      await checkAuth();
      document.getElementById('landing-page').hidden = !!currentUser;
      document.getElementById('dashboard-shell').hidden = !currentUser;
      if (!currentUser) {
        const authError = new URLSearchParams(window.location.search).get('auth_error');
        if (authError) {
          showConfirmDialog({ title: 'خطای ورود', message: authError, isAlertOnly: true, color: 'rose', icon: 'alert-circle', confirmText: 'متوجه شدم' });
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        return;
      }
      await loadExercises();
      
      const savedTab = new URLSearchParams(window.location.search).get('auth') === 'success' ? 'dashboard' : localStorage.getItem('active_tab') || 'dashboard';
      switchTab(savedTab);
      
      await checkUrlParams();
    });

    async function checkUrlParams() {
      const urlParams = new URLSearchParams(window.location.search);
      
      if (urlParams.get('auth') === 'success') {
        window.history.replaceState({}, document.title, window.location.pathname);
        showNotification('با موفقیت وارد حساب کاربری شدید', 'success');
        await migrateGuestRoutines();

        const pendingImport = sessionStorage.getItem('pending_import_routine');
        if (pendingImport) {
          sessionStorage.removeItem('pending_import_routine');
          await importRoutine(pendingImport);
        }
      }

      if (urlParams.get('auth_error')) {
        showConfirmDialog({
          title: 'خطای ورود',
          message: decodeURIComponent(urlParams.get('auth_error')),
          isAlertOnly: true,
          color: 'rose',
          icon: 'alert-circle',
          confirmText: 'متوجه شدم'
        });
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      const shareRoutineId = urlParams.get('share_routine');
      if (shareRoutineId) {
        await openSharedRoutinePreview(shareRoutineId);
      }

      const presetParam = urlParams.get('preset');
      if (presetParam) {
        window.history.replaceState({}, document.title, window.location.pathname);
        setTimeout(async () => {
          if (typeof loadPreloadedPresets === 'function') {
            await loadPreloadedPresets();
          }
          if (typeof openPreloadedPresetsSection === 'function') {
            openPreloadedPresetsSection();
          }
          setTimeout(() => {
            const targetBtn = document.querySelector(\`button[onclick*="'\${presetParam}'"]\`);
            const targetCard = targetBtn ? targetBtn.closest('.card-glass-interactive') : null;
            if (targetCard) {
              targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
              targetCard.classList.add('is-highlighted');
              setTimeout(() => targetCard.classList.remove('is-highlighted'), 3000);
            }
          }, 350);
        }, 150);
      }
    }

    // --- Tab Switching Engine (Preserves Active Tab on Refresh) ---
    function switchTab(tabId) {
      localStorage.setItem('active_tab', tabId);

      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      const target = document.getElementById('tab-' + tabId);
      if (target) target.classList.remove('hidden');

      document.querySelectorAll('.nav-desktop-btn, .nav-mobile-btn').forEach(btn => {
        const isActive = btn.id === 'nav-d-' + tabId || btn.id === 'nav-m-' + tabId;
        btn.classList.toggle('is-active', isActive);
        if (isActive) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
      });

      ['nav-d-profile', 'nav-m-profile'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('is-active', tabId === 'profile');
      });

      if (tabId === 'dashboard') {
        loadDashboardData();
        checkActiveWorkout();
      } else if (tabId === 'history') {
        loadHistoryTab();
      } else if (tabId === 'movements') {
        loadRoutines();
        if (exercisesCache.length === 0) {
          loadExercises();
        } else if (!exercisesRenderedOnce) {
          renderExercisesGrid();
        }
        renderInlineDraftExercises();
      } else if (tabId === 'plan') {
        loadWeeklyPlan();
      } else if (tabId === 'presets') {
        loadSmartSuggestions().then(loadPreloadedPresets);
      } else if (tabId === 'profile') {
        loadProfileData();
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
      lucide.createIcons();
    }

    // --- Auth Management ---
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          currentUser = data.authenticated && data.user ? data.user : null;
          if (currentUser) renderUserUI(currentUser);
          else renderAuthPrompt();
        } else {
          currentUser = null;
          renderAuthPrompt();
        }
      } catch (e) {
        currentUser = null;
        renderAuthPrompt();
      }
    }

    // --- Avatars: the CHTH kit's (chth-kit/display.js avatarHtml) ---
    // The photo over the person's initials on a colour from their name. Google avatar URLs
    // expire: the kit's script marks a dead photo (.is-broken) and the initials show instead.
    // Decorative here (the button around it is labelled), so hidden from screen readers.
    function kitAvatar(name, src, sizeClass) {
      const words = String(name || '').trim().split(/\s+/).filter(Boolean);
      const first = (w) => Array.from(w)[0] || '';
      const initials = !words.length ? '?'
        : (words.length === 1 ? first(words[0]) : first(words[0]) + (/[\u0600-\u06FF]/.test(words[0]) ? '\u200c' : '') + first(words[words.length - 1])).toUpperCase();
      let hue = 0;
      for (const ch of String(name || '')) hue = (hue * 31 + ch.codePointAt(0)) % 360;
      return '<span class="chth-avatar' + (sizeClass ? ' ' + sizeClass : '') + '" style="--chth-avatar-hue:' + hue + '" aria-hidden="true">'
        + '<span class="chth-avatar__initials">' + escapeHtml(initials) + '</span>'
        + (src ? '<img class="chth-avatar__img" src="' + escapeHtml(src) + '" alt="" decoding="async">' : '')
        + '</span>';
    }

    function renderUserUI(user) {
      const desktopTopAuth = document.getElementById('desktop-top-auth');
      const mobileTopAuth = document.getElementById('mobile-top-auth');
      const avatarName = user.name || user.email || '';
      const activeTab = localStorage.getItem('active_tab') || 'dashboard';
      const activeCls = activeTab === 'profile' ? ' is-active' : '';

      if (desktopTopAuth) {
        desktopTopAuth.innerHTML = \`
          <button onclick="switchTab('profile')" id="nav-d-profile" data-chth-tip="پروفایل و اهداف" aria-label="پروفایل و اهداف" class="account-chip\${activeCls}">
            \${kitAvatar(avatarName, user.avatar_url, 'chth-avatar--xs')}
            <span class="hidden xl:inline max-w-[110px] truncate">\${escapeHtml(user.name || 'حساب کاربری')}</span>
          </button>
          <button onclick="logout()" data-chth-tip="خروج از حساب" aria-label="خروج از حساب" class="chth-btn chth-btn--icon chth-btn--icon-danger">
            <i data-lucide="log-out" class="w-4 h-4"></i>
          </button>
        \`;
      }

      if (mobileTopAuth) {
        mobileTopAuth.innerHTML = \`
          <button onclick="switchTab('profile')" id="nav-m-profile" data-chth-tip="پروفایل و اهداف" aria-label="پروفایل و اهداف" class="account-chip p-0.5\${activeCls}">
            \${kitAvatar(avatarName, user.avatar_url, 'chth-avatar--sm')}
          </button>
          <button onclick="logout()" data-chth-tip="خروج از حساب" aria-label="خروج از حساب" class="chth-btn chth-btn--icon chth-btn--icon-danger">
            <i data-lucide="log-out" class="w-4 h-4"></i>
          </button>
        \`;
      }

      const headerAvatar = document.getElementById('prof-header-avatar');
      const headerName = document.getElementById('prof-header-name');
      const headerEmail = document.getElementById('prof-header-email');
      if (headerAvatar) headerAvatar.innerHTML = kitAvatar(avatarName, user.avatar_url);
      if (headerName) headerName.innerText = user.name || 'حساب کاربری';
      if (headerEmail) headerEmail.innerText = user.email || '';

      const guestBanner = document.getElementById('profile-guest-sync-banner');
      if (guestBanner) guestBanner.classList.add('hidden');

      loadNotifyCard();
      loadAgentsCard();
      lucide.createIcons();
    }

    function renderAuthPrompt() {
      const desktopTopAuth = document.getElementById('desktop-top-auth');
      const mobileTopAuth = document.getElementById('mobile-top-auth');
      const activeTab = localStorage.getItem('active_tab') || 'dashboard';
      const activeCls = activeTab === 'profile' ? ' is-active' : '';

      const chip = (id) => \`
        <button onclick="switchTab('profile')" id="\${id}" data-chth-tip="پروفایل و اهداف" class="account-chip no-avatar\${activeCls}">
          <i data-lucide="user" class="w-4 h-4"></i>
          <span>پروفایل</span>
        </button>
      \`;
      if (desktopTopAuth) desktopTopAuth.innerHTML = chip('nav-d-profile');
      if (mobileTopAuth) mobileTopAuth.innerHTML = chip('nav-m-profile');

      const headerName = document.getElementById('prof-header-name');
      const headerEmail = document.getElementById('prof-header-email');
      if (headerName) headerName.innerText = 'حساب کاربری مهمان';
      if (headerEmail) headerEmail.innerText = 'حالت محلی (آفلاین)';

      const guestBanner = document.getElementById('profile-guest-sync-banner');
      if (guestBanner) guestBanner.classList.remove('hidden');

      lucide.createIcons();
    }

    function loginWithChth() {
      window.location.href = '/api/auth/login';
    }

    async function logout() {
      const confirmed = await showConfirmDialog({
        title: 'خروج از حساب',
        message: 'آیا مایلید از حساب کاربری خود خارج شوید؟',
        confirmText: 'خروج از حساب',
        color: 'rose',
        icon: 'log-out'
      });
      if (!confirmed) return;

      if (outboxSize()) {
        const discardChanges = await showConfirmDialog({
          title: 'تغییرات همگام‌نشده',
          message: toPersianDigits(outboxSize()) + ' تغییر هنوز به سرور نرسیده است و با خروج از حساب از بین می‌رود. ابتدا به اینترنت وصل شوید تا همگام شوند.',
          confirmText: 'خروج و حذف تغییرات',
          color: 'rose',
          icon: 'cloud-off'
        });
        if (!discardChanges) return;
      }
      try { await fetch('/api/auth/logout', { method: 'POST' }); } catch (e) {}
      clearOfflineData();
      await clearOfflineApiCache();
      currentUser = null;
      window.location.reload();
    }

    // ============================================================================
    // WORKOUT FLOW: INTERACTIVE TO-DO CHECKLIST FOR ONGOING WORKOUTS
    // ============================================================================
    async function loadDashboardData() {
      if (!currentUser) {
        // Guest User Dashboard Stats from LocalStorage History
        const history = JSON.parse(localStorage.getItem('guest_workout_history') || '[]');
        const totalWorkouts = history.length;
        const totalVolumeKg = history.reduce((sum, h) => sum + (h.total_volume_kg || 0), 0);
        const tonnage = (totalVolumeKg / 1000).toFixed(1);

        const statStreak = document.getElementById('stat-streak');
        if (statStreak) statStreak.innerText = toPersianDigits(totalWorkouts > 0 ? 1 : 0) + ' روز';
        const heroStreak = document.getElementById('hero-streak-text');
        if (heroStreak) heroStreak.innerText = 'استریک: ' + toPersianDigits(totalWorkouts > 0 ? 1 : 0) + ' روز';
        const statTotalWorkouts = document.getElementById('stat-total-workouts');
        if (statTotalWorkouts) statTotalWorkouts.innerText = toPersianDigits(totalWorkouts) + ' جلسه';
        const statTotalVolume = document.getElementById('stat-total-volume');
        if (statTotalVolume) statTotalVolume.innerText = toPersianDigits(tonnage) + ' تن';
        const statPrsCount = document.getElementById('stat-prs-count');
        if (statPrsCount) statPrsCount.innerText = '۰ حرکت';

        updateReturnWorkout(history);
        renderRecentWorkouts(history);
        renderHeroBarbell(
          countSessionsInLastDays(history.map(h => h.start_time || h.end_time || h.date), 7),
          Number(currentProfile?.target_weekly_workouts) || 4
        );
        checkActiveWorkout();
        loadDashboardRoutines();
        return;
      }

      try {
        const res = await fetch('/api/analytics/dashboard');
        if (!res.ok) return;
        const data = await res.json();

        document.getElementById('stat-streak').innerText = toPersianDigits(data.streakDays) + ' روز';
        document.getElementById('hero-streak-text').innerText = 'استریک: ' + toPersianDigits(data.streakDays) + ' روز';
        document.getElementById('stat-total-workouts').innerText = toPersianDigits(data.totalWorkouts) + ' جلسه';
        
        const tonnage = (data.totalVolumeKg / 1000).toFixed(1);
        document.getElementById('stat-total-volume').innerText = toPersianDigits(tonnage) + ' تن';
        document.getElementById('stat-prs-count').innerText = toPersianDigits(data.latestPRs ? data.latestPRs.length : 0) + ' حرکت';

        updateReturnWorkout(data.recentWorkouts || []);
        renderRecentWorkouts(data.recentWorkouts || []);
        await loadDashboardCalendarAndProgress();

        if (data.activeSession) {
          activeSession = data.activeSession;
          showActiveWorkoutInDashboard(true);
        } else {
          showActiveWorkoutInDashboard(false);
        }

        loadDashboardRoutines();
      } catch (err) {}
    }

    // Exercises fully done at the last render; null until the session's first render
    let lastDoneExerciseIds = null;
    let inputSessionId = null;

    function showActiveWorkoutInDashboard(hasActive, { enter = false } = {}) {
      const activeContainer = document.getElementById('dashboard-active-workout-container');
      const deskBadge = document.getElementById('active-badge-d');
      const mobBadge = document.getElementById('active-badge-m');

      document.getElementById('return-workout')?.classList.toggle('hidden', hasActive || !returnWorkout);
      if (hasActive && activeSession) {
        if (inputSessionId !== activeSession.id) {
          currentExerciseWeights = {};
          currentExerciseReps = {};
          autoSeededInputs.clear();
          inputSessionId = activeSession.id;
        }
        document.getElementById('first-workout')?.classList.add('hidden');
        document.getElementById('workout-recap')?.classList.add('hidden');
        activeContainer?.classList.remove('hidden');
        if (enter && activeContainer) {
          activeContainer.classList.remove('is-entering');
          activeContainer.getBoundingClientRect();
          activeContainer.classList.add('is-entering');
          activeContainer.addEventListener('animationend', () => activeContainer.classList.remove('is-entering'), { once: true });
        }
        deskBadge?.classList.remove('hidden');
        mobBadge?.classList.remove('hidden');
        renderActiveWorkoutTodoList();
        startActiveStopwatch();
      } else {
        activeContainer?.classList.add('hidden');
        deskBadge?.classList.add('hidden');
        mobBadge?.classList.add('hidden');
        if (activeTimerInterval) clearInterval(activeTimerInterval);
        lastDoneExerciseIds = null;
        lastRingOffsets = {};
        closeExerciseSheet();
      }
      lucide.createIcons();
    }

    async function checkActiveWorkout() {
      if (currentUser) {
        try {
          const res = await fetch('/api/workouts/active');
          const data = await res.json();
          activeSession = data.session;
          showActiveWorkoutInDashboard(!!activeSession);
        } catch (err) {}
      } else {
        try {
          const savedGuest = localStorage.getItem('jesm_guest_active_session');
          if (savedGuest) {
            activeSession = JSON.parse(savedGuest);
            showActiveWorkoutInDashboard(!!activeSession);
          } else {
            showActiveWorkoutInDashboard(false);
          }
        } catch (err) {
          showActiveWorkoutInDashboard(false);
        }
      }
    }

    async function startQuickWorkout() {
      if (!(await ensurePreWorkoutCheckin('تمرین آزاد'))) return;
      if (currentUser) {
        try {
          const res = await fetch('/api/workouts/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'تمرین آزاد' })
          });
          const data = await res.json();
          if (data.success) {
            activeSession = data.session;
            switchTab('dashboard');
            showActiveWorkoutInDashboard(true, { enter: true });
            showNotification('تمرین آزاد شروع شد! حرکات را اضافه کنید', 'success');
          } else {
            showNotification(data.error || 'خطا در شروع تمرین', 'error');
          }
        } catch (e) {
          showNotification('خطا در شروع تمرین', 'error');
        }
      } else {
        // Guest Quick Workout
        activeSession = {
          id: 'guest-session-' + Date.now(),
          user_id: 'guest',
          title: 'تمرین آزاد',
          routine_id: null,
          start_time: new Date().toISOString(),
          total_volume_kg: 0,
          planned_exercises: [],
          set_logs: []
        };
        localStorage.setItem('jesm_guest_active_session', JSON.stringify(activeSession));
        switchTab('dashboard');
        showActiveWorkoutInDashboard(true, { enter: true });
        showNotification('تمرین آزاد شروع شد! حرکات را اضافه کنید', 'success');
      }
    }

    async function startRoutineWorkout(routineId) {
      if (!(await ensurePreWorkoutCheckin())) return;
      if (currentUser) {
        try {
          const res = await fetch('/api/workouts/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ routine_id: routineId })
          });
          const data = await res.json();
          if (data.success) {
            activeSession = data.session;
            switchTab('dashboard');
            showActiveWorkoutInDashboard(true, { enter: true });
            showNotification('برنامه با موفقیت فعال شد! حرکات در دسترس هستند.', 'success');
          } else {
            showNotification(data.error || 'خطا در اجرای برنامه', 'error');
          }
        } catch (e) {
          showNotification('خطا در اجرای برنامه', 'error');
        }
      } else {
        // Guest Routine Workout
        try {
          let routine = null;
          const guestRoutines = JSON.parse(localStorage.getItem('guest_routines') || '[]');
          routine = guestRoutines.find(r => r.id === routineId);

          if (!routine) {
            try {
              const res = await fetch('/api/routines/' + routineId);
              if (res.ok) {
                const data = await res.json();
                routine = data.routine;
              }
            } catch (e) {}
          }

          const plannedExercises = (routine?.exercises || []).map((ex, idx) => ({
            exercise_id: ex.exercise_id || ex.id || ('ex-' + idx),
            name_fa: ex.name_fa || ex.exercise_name_fa || ex.name_en || 'حرکت تمرینی',
            name_en: ex.name_en || ex.exercise_name_en || '',
            gif_url: ex.gif_url || ex.exercise_gif_url || '',
            category_fa: ex.category_fa || ex.exercise_category_fa || '',
            target_sets: Number(ex.target_sets || ex.sets) || 4,
            target_reps: Number(ex.target_reps || ex.reps) || 10,
            rest_seconds: Number(ex.rest_seconds) || 60,
            superset_next: Number(ex.superset_next) ? 1 : 0
          }));

          activeSession = {
            id: 'guest-session-' + Date.now(),
            user_id: 'guest',
            title: routine?.title || 'تمرین بر اساس برنامه',
            routine_id: routineId,
            start_time: new Date().toISOString(),
            total_volume_kg: 0,
            planned_exercises: plannedExercises,
            set_logs: []
          };

          localStorage.setItem('jesm_guest_active_session', JSON.stringify(activeSession));
          switchTab('dashboard');
          showActiveWorkoutInDashboard(true, { enter: true });
          showNotification('برنامه تمرینی فعال شد! حرکات آماده ثبت هستند.', 'success');
        } catch (err) {
          showNotification('خطا در اجرای برنامه تمرینی', 'error');
        }
      }
    }

    function startActiveStopwatch() {
      if (activeTimerInterval) clearInterval(activeTimerInterval);
      
      const timerDisplay = document.getElementById('active-timer-display');
      if (!timerDisplay || !activeSession) return;

      const startTime = new Date(activeSession.start_time).getTime();

      function update() {
        const now = Date.now();
        const diffSec = Math.max(0, Math.floor((now - startTime) / 1000));
        
        const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
        const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
        const s = String(diffSec % 60).padStart(2, '0');
        
        timerDisplay.innerText = toPersianDigits(h + ':' + m + ':' + s);
      }

      update();
      activeTimerInterval = setInterval(update, 1000);
    }

    // --- Extra Sets & Input Cache State (Per session/exercise) ---
    let extraSetsCount = {};
    let currentExerciseWeights = {};
    let currentExerciseReps = {};

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Odometer roll: the new number slides in from the side it's counting toward
    function rollValue(el, text, dir) {
      if (el.innerText === text) return;
      el.getAnimations().forEach(a => a.cancel());
      el.innerText = text;
      const from = prefersReducedMotion.matches || !dir ? 'none' : \`translateY(\${dir > 0 ? 45 : -45}%)\`;
      el.animate(
        [{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
    }

    function formatOngoingWeight(kg) {
      return kg > 0 ? toPersianDigits(kg) + ' کیلو' : '';
    }

    function adjustOngoingWeight(exerciseId, delta) {
      const currentVal = parseFloat(currentExerciseWeights[exerciseId] !== undefined ? currentExerciseWeights[exerciseId] : 0) || 0;
      const newVal = Math.max(0, Math.round((currentVal + delta) * 10) / 10);
      if (newVal === currentVal) return;
      autoSeededInputs.delete(exerciseId);
      currentExerciseWeights[exerciseId] = newVal;
      document.querySelectorAll(\`[data-weight-for="\${exerciseId}"]\`).forEach(el => rollValue(el, toPersianDigits(newVal), delta));
      document.querySelectorAll(\`[data-weight-label-for="\${exerciseId}"]\`).forEach(el => { el.innerText = formatOngoingWeight(newVal); el.classList.remove('text-accent'); });
      refreshBarbellTools(exerciseId);
    }

    function adjustOngoingReps(exerciseId, delta) {
      const currentVal = parseInt(currentExerciseReps[exerciseId] !== undefined ? currentExerciseReps[exerciseId] : 10) || 10;
      const newVal = Math.max(1, Math.min(100, currentVal + delta));
      if (newVal === currentVal) return;
      autoSeededInputs.delete(exerciseId);
      currentExerciseReps[exerciseId] = newVal;
      document.querySelectorAll(\`[data-reps-for="\${exerciseId}"]\`).forEach(el => rollValue(el, toPersianDigits(newVal), delta));
    }

    // --- Barbell tools: plates per side & warm-up ramp (client-only, never logged) ---
    const BAR_KG = 20;
    const PLATE_SIZES = [25, 20, 15, 10, 5, 2.5, 1.25];
    const PLATE_STYLE = {
      25: ['#DE4A3A', 100], 20: ['#3D7BE0', 100], 15: ['#F0C33C', 90], 10: ['#45A56A', 78],
      5: ['#E9E7E2', 60], 2.5: ['var(--steel)', 48], 1.25: ['var(--steel)', 40]
    };
    let barbellToolsOpen = {};
    let warmupDone = {};

    // Greedy per side; leftover is what can't be loaded with the plates above
    function calcPlates(target, bar = BAR_KG) {
      let perSide = Math.max(0, (target - bar) / 2);
      const plates = [];
      PLATE_SIZES.forEach(size => {
        while (perSide >= size - 1e-9) {
          plates.push(size);
          perSide -= size;
        }
      });
      return { plates, leftover: Math.round(perSide * 2 * 100) / 100 };
    }

    // bar×10, 40%×5, 60%×3, 80%×2 — rounded to 2.5 kg, nothing at or below the empty bar after the first
    function warmupSets(work, bar = BAR_KG) {
      if (!(work > bar)) return [];
      const ramp = [[0.4, 5], [0.6, 3], [0.8, 2]];
      const sets = [{ kg: bar, reps: 10 }];
      ramp.forEach(([pct, reps]) => {
        const kg = Math.round(work * pct / 2.5) * 2.5;
        if (kg > sets[sets.length - 1].kg && kg < work) sets.push({ kg, reps });
      });
      return sets;
    }

    function isBarbellExercise(exerciseId) {
      const ex = (exercisesCache || []).find(e => e.id === exerciseId);
      return !!ex && ex.equipment === 'barbell';
    }

    function toggleBarbellTools(exerciseId) {
      barbellToolsOpen[exerciseId] = !barbellToolsOpen[exerciseId];
      const panel = document.getElementById(\`bar-tools-\${exerciseId}\`);
      const btn = document.getElementById(\`bar-tools-btn-\${exerciseId}\`);
      if (panel) panel.classList.toggle('hidden', !barbellToolsOpen[exerciseId]);
      if (btn) btn.setAttribute('aria-expanded', barbellToolsOpen[exerciseId] ? 'true' : 'false');
      refreshBarbellTools(exerciseId);
    }

    function toggleWarmupSet(exerciseId, idx) {
      const key = exerciseId + ':' + idx;
      warmupDone[key] = !warmupDone[key];
      refreshBarbellTools(exerciseId);
    }

    function refreshBarbellTools(exerciseId) {
      const panel = document.getElementById(\`bar-tools-\${exerciseId}\`);
      if (!panel || !barbellToolsOpen[exerciseId]) return;
      const work = parseFloat(currentExerciseWeights[exerciseId]) || 0;
      const { plates, leftover } = calcPlates(work);
      const warmups = warmupSets(work);

      const platesHtml = work <= BAR_KG
        ? \`<p class="text-11 text-zinc-400">فقط میله خالی (\${toPersianDigits(BAR_KG)} کیلوگرم)</p>\`
        : \`<div class="bar-sleeve" role="img" aria-label="وزنه‌های هر طرف: \${plates.map(p => toPersianDigits(p)).join('، ')}">
            \${plates.map(p => \`<span class="bar-plate" style="background: \${PLATE_STYLE[p][0]}; height: \${PLATE_STYLE[p][1] * 0.52}px"></span>\`).join('')}
          </div>
          <p class="text-11 text-zinc-300">هر طرف: <span class="font-mono">\${plates.map(p => toPersianDigits(p)).join(' + ')}</span></p>
          \${leftover > 0 ? \`<p class="text-11 text-[color:var(--gold)]">\${toPersianDigits(leftover)} کیلوگرم با این وزنه‌ها قابل بستن نیست</p>\` : ''}\`;

      const warmupHtml = warmups.length === 0
        ? '<p class="text-11 text-zinc-400">برای گرم کردن، وزن ست اصلی را بیشتر از میله خالی تنظیم کنید.</p>'
        : warmups.map((w, i) => {
            const done = !!warmupDone[exerciseId + ':' + i];
            return \`<button type="button" onclick="toggleWarmupSet('\${exerciseId}', \${i})" aria-pressed="\${done}" class="warmup-row \${done ? 'is-done' : ''}">
              <span>\${toPersianDigits(i + 1)}. \${toPersianDigits(w.kg)} کیلوگرم × \${toPersianDigits(w.reps)}</span>
              <i data-lucide="\${done ? 'check-circle-2' : 'circle'}" class="w-3.5 h-3.5"></i>
            </button>\`;
          }).join('');

      panel.innerHTML = \`
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <h5 class="text-11 font-bold text-zinc-300">بستن وزنه برای \${toPersianDigits(work)} کیلوگرم</h5>
            \${platesHtml}
          </div>
          <div class="space-y-1.5">
            <h5 class="text-11 font-bold text-zinc-300">ست‌های گرم کردن <span class="font-normal text-zinc-500">(ثبت نمی‌شوند)</span></h5>
            <div class="space-y-1">\${warmupHtml}</div>
          </div>
        </div>\`;
      lucide.createIcons();
    }

    // Ring fill at the last render, so a ring that just changed (set logged, removed or added) animates
    let lastRingOffsets = {};
    let loggingSetFor = {};

    function getOngoingItemSets(item) {
      const extra = extraSetsCount[item.id] || 0;
      const totalSets = Math.max(item.target_sets + extra, item.logs.length);
      const completedSetsCount = item.logs.length;
      return { totalSets, completedSetsCount, isAllDone: completedSetsCount >= totalSets && totalSets > 0 };
    }

    // Ring circles use pathLength="100", so the offset is simply the undone percentage
    function setRingOffset(done, total) {
      return total > 0 ? 100 - Math.min(100, (done / total) * 100) : 100;
    }

    function seedOngoingInputs(item) {
      const suggestion = progressionSuggestion(item);
      const latestLog = item.logs.length > 0 ? item.logs[item.logs.length - 1] : previousExerciseLogs[item.id];
      if (currentExerciseWeights[item.id] === undefined) {
        currentExerciseWeights[item.id] = suggestion ? suggestion.weight_kg : (latestLog && latestLog.weight_kg > 0 ? latestLog.weight_kg : 0);
        if (item.logs.length === 0) autoSeededInputs.add(item.id);
      }
      if (currentExerciseReps[item.id] === undefined) {
        currentExerciseReps[item.id] = suggestion ? suggestion.reps : (latestLog ? latestLog.reps : (item.target_reps || 10));
      }
    }

    // One compact row per movement: tap the name for the guide, − / + for reps, the ring logs a set
    function renderOngoingExerciseItem(item, exIdx, justDone = false) {
      const { totalSets, completedSetsCount, isAllDone } = getOngoingItemSets(item);
      seedOngoingInputs(item);
      // Today's suggestion seeds the reps and weight, so the row shows it by tinting them
      const suggestion = progressionSuggestion(item);
      const weight = currentExerciseWeights[item.id];
      const reps = currentExerciseReps[item.id];

      const offset = setRingOffset(completedSetsCount, totalSets);
      const prevOffset = lastRingOffsets[item.id];
      const ringFrom = prevOffset !== undefined && prevOffset !== offset ? \`data-ring-from="\${prevOffset}"\` : '';
      const ringLabel = isAllDone
        ? 'همه ست‌ها انجام شد؛ برای جزئیات بزنید'
        : \`ثبت ست \${toPersianDigits(completedSetsCount + 1)} از \${toPersianDigits(totalSets)}\`;

      return \`
        <div id="ongoing-item-\${item.id}" class="ex-row \${isAllDone ? 'is-done' : ''} \${justDone ? 'just-done' : ''}">
          <button type="button" class="ex-row-main" onclick="openExerciseSheet('\${item.id}')" aria-haspopup="dialog">
            \${item.gif_url
              ? \`<img src="\${item.gif_url}" class="ex-row-thumb" alt="" loading="lazy" decoding="async">\`
              : \`<span class="ex-row-thumb icon-box icon-box-emerald"><i data-lucide="dumbbell" class="w-4 h-4"></i></span>\`}
            <span class="min-w-0">
              <span class="ex-row-name">\${escapeHtml(item.name_fa)}</span>
              <span class="ex-row-meta">
                \${toPersianDigits(item.target_sets)} × \${toPersianDigits(item.target_reps)}
                <span data-weight-label-for="\${item.id}" \${suggestion ? \`class="text-accent" title="\${formatSuggestion(suggestion)}"\` : ''}>\${formatOngoingWeight(weight)}\${suggestion && suggestion.reason === 'increase' ? ' ↑' : ''}</span>
                \${item.superset_next ? '<span class="block text-accent">سوپرست با حرکت بعد</span>' : ''}
              </span>
            </span>
          </button>

          <div class="rep-pill" role="group" aria-label="تعداد تکرار">
            <button type="button" onclick="adjustOngoingReps('\${item.id}', -1)" class="rep-pill-btn" aria-label="کاهش تکرار">−</button>
            <span class="rep-pill-value"><span class="roll" data-reps-for="\${item.id}">\${toPersianDigits(reps)}</span></span>
            <button type="button" onclick="adjustOngoingReps('\${item.id}', 1)" class="rep-pill-btn" aria-label="افزایش تکرار">+</button>
          </div>

          <button type="button" class="set-ring" onclick="logNextSet('\${item.id}')" aria-label="\${ringLabel}" data-chth-tip="\${ringLabel}">
            <!-- The kit's progress ring (chth-ring); --chth-ring is the share of sets done -->
            <span class="chth-ring chth-ring--sm\${isAllDone ? ' chth-ring--done' : ''}" style="--chth-ring: \${(100 - offset) / 100}" aria-hidden="true">
              <svg viewBox="0 0 100 100">
                <circle class="chth-ring__track" cx="50" cy="50" r="42" pathLength="100"></circle>
                <circle class="chth-ring__arc\${completedSetsCount === 0 ? ' is-empty' : ''}" cx="50" cy="50" r="42" pathLength="100" data-ring-to="\${offset}" \${ringFrom}></circle>
              </svg>
              <span class="chth-ring__label">
                \${isAllDone
                  ? '<i data-lucide="check" class="w-4 h-4 stroke-[3]"></i>'
                  : \`\${toPersianDigits(completedSetsCount)}/\${toPersianDigits(totalSets)}\`}
              </span>
            </span>
          </button>
        </div>
      \`;
    }

    // Ring tap: log the first open set with the row's current reps & weight
    async function logNextSet(exerciseId) {
      if (!activeSession || loggingSetFor[exerciseId]) return;
      const item = buildOngoingItems().find(i => i.id === exerciseId);
      if (!item) return;
      const { totalSets, isAllDone } = getOngoingItemSets(item);
      if (isAllDone) {
        openExerciseSheet(exerciseId);
        return;
      }

      let setNum = 1;
      while (setNum <= totalSets && item.logs.some(l => l.set_number === setNum)) setNum++;

      loggingSetFor[exerciseId] = true;
      document.querySelector(\`#ongoing-item-\${exerciseId} .set-ring\`)?.classList.add('is-busy');
      try {
        await toggleSetCheckbox(exerciseId, setNum, null);
      } finally {
        loggingSetFor[exerciseId] = false;
        document.querySelector(\`#ongoing-item-\${exerciseId} .set-ring\`)?.classList.remove('is-busy');
      }
    }

    // --- Exercise detail popup: GIF, guide and the full set controls ---
    let exerciseSheetId = null;

    function openExerciseSheet(exerciseId) {
      const item = buildOngoingItems().find(i => i.id === exerciseId);
      if (!item) return;
      const ex = (exercisesCache || []).find(e => e.id === exerciseId);
      const gif = item.gif_url || ex?.gif_url || '';
      const guide = ex?.instructions_fa || ex?.instructions_en || '';

      // The same tags as the movement card in the library
      const tags = ex ? \`<span class="absolute top-2 right-2 chth-badge chth-badge--overlay">\${ex.category_fa || ''}</span>
        <span class="absolute top-2 left-2 chth-badge chth-badge--overlay">\${ex.equipment_fa || ''}</span>\` : '';
      document.getElementById('ex-sheet-media').innerHTML = (gif
        ? \`<img src="\${gif}" alt="\${escapeHtml(item.name_fa)}" decoding="async" onerror="this.parentElement.classList.add('hidden')">\`
        : (ex ? renderExerciseMuscleMap(ex) : '')) + tags;
      document.getElementById('ex-sheet-media').classList.toggle('hidden', !gif && !ex);
      document.getElementById('ex-sheet-title').innerText = item.name_fa;
      document.getElementById('ex-sheet-subtitle').innerText = item.name_en || ex?.name_en || '';

      // Last session and today's suggestion live here; the list row stays one line
      const prev = previousExerciseLogs[item.id];
      const suggestion = progressionSuggestion(item);
      const prevHtml = (prev || suggestion) ? \`<div class="text-12 text-zinc-400 flex flex-wrap gap-x-4 gap-y-1">
          \${suggestion ? \`<span class="text-accent">\${formatSuggestion(suggestion)}</span>\` : ''}
          \${prev ? \`<span>جلسه قبل: <span class="text-zinc-200">\${toPersianDigits(prev.weight_kg)} کیلو × \${toPersianDigits(prev.reps)}</span></span>\` : ''}
        </div>\` : '';
      document.getElementById('ex-sheet-info').innerHTML = prevHtml + (ex ? \`
        <div class="text-12 text-zinc-400 leading-relaxed card-glass-subtle p-2.5 space-y-1">
          <p><span class="text-emerald-400 font-medium">عضله اصلی:</span> <span class="text-zinc-200">\${ex.target_muscles || '—'}</span></p>
          \${ex.secondary_muscles ? \`<p><span class="text-zinc-400 font-medium">عضلات کمکی:</span> <span class="text-zinc-300">\${ex.secondary_muscles}</span></p>\` : ''}
        </div>
        \${guide ? \`
        <div class="space-y-1.5">
          <h4 class="text-xs font-bold text-white flex items-center gap-1.5">
            <i data-lucide="book-open" class="w-3.5 h-3.5 text-emerald-400"></i>
            <span>راهنمای اجرای حرکت</span>
          </h4>
          <p class="text-12 text-zinc-300 whitespace-pre-line leading-relaxed" \${ex.instructions_fa ? '' : 'dir="ltr"'}>\${guide}</p>
        </div>\` : ''}
      \` : '');

      exerciseSheetId = exerciseId;
      renderExerciseSheetControls();
      openKitDialog('ex-sheet-modal', closeExerciseSheet);
      document.querySelector('#ex-sheet-modal .chth-dialog__body').scrollTop = 0;
      lucide.createIcons();
    }

    // Logging the final open set from the popup finishes the movement: let the check land, then close
    async function logSetFromSheet(exerciseId, setNum) {
      if (loggingSetFor[exerciseId]) return;
      loggingSetFor[exerciseId] = true;
      try {
        await toggleSetCheckbox(exerciseId, setNum, null);
      } finally {
        loggingSetFor[exerciseId] = false;
      }
      const item = buildOngoingItems().find(i => i.id === exerciseId);
      if (item && getOngoingItemSets(item).isAllDone && exerciseSheetId === exerciseId) {
        setTimeout(() => { if (exerciseSheetId === exerciseId) closeExerciseSheet(); }, 350);
      }
    }

    function closeExerciseSheet() {
      if (exerciseSheetId === null) return;
      exerciseSheetId = null;
      closeKitDialog('ex-sheet-modal');
      // After the sheet's closing animation, so the media doesn't vanish while it slides away
      setTimeout(function() { if (exerciseSheetId === null) document.getElementById('ex-sheet-media').innerHTML = ''; }, 250);
    }

    function renderExerciseSheetControls() {
      if (exerciseSheetId === null) return;
      const item = buildOngoingItems().find(i => i.id === exerciseSheetId);
      if (!item) {
        closeExerciseSheet();
        return;
      }
      const { totalSets } = getOngoingItemSets(item);
      seedOngoingInputs(item);

      let chips = '';
      for (let sNum = 1; sNum <= totalSets; sNum++) {
        const log = item.logs.find(l => l.set_number === sNum) || item.logs[sNum - 1];
        chips += log
          ? \`<button type="button" onclick="toggleSetCheckbox('\${item.id}', \${sNum}, '\${log.id}')" data-chth-tip="ست \${toPersianDigits(sNum)} انجام شد (کلیک برای حذف)" class="set-chip is-done">
              <i data-lucide="check" class="stroke-[3]"></i>
              <span>ست \${toPersianDigits(sNum)}</span>
              \${log.weight_kg > 0 ? \`<span class="text-11 opacity-75 font-mono font-normal">\${toPersianDigits(log.weight_kg)}×\${toPersianDigits(log.reps)}</span>\` : ''}
              \${log.is_pr ? '<span class="chth-badge chth-badge--warning">PR</span>' : ''}
            </button>\`
          : \`<button type="button" onclick="logSetFromSheet('\${item.id}', \${sNum})" data-chth-tip="ثبت انجام ست \${toPersianDigits(sNum)}" class="set-chip">
              <i data-lucide="circle"></i>
              <span>ست \${toPersianDigits(sNum)}</span>
            </button>\`;
      }

      document.getElementById('ex-sheet-controls').innerHTML = \`
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <div class="chth-stepper">
              <span class="chth-stepper__label">وزن</span>
              <button type="button" onclick="adjustOngoingWeight('\${item.id}', -2.5)" class="chth-stepper__btn" aria-label="کاهش وزن">−</button>
              <span class="chth-stepper__input"><span class="roll" data-weight-for="\${item.id}">\${toPersianDigits(currentExerciseWeights[item.id])}</span></span>
              <button type="button" onclick="adjustOngoingWeight('\${item.id}', 2.5)" class="chth-stepper__btn" aria-label="افزایش وزن">+</button>
              <span class="chth-stepper__unit">kg</span>
            </div>
            <div class="chth-stepper">
              <span class="chth-stepper__label">تکرار</span>
              <button type="button" onclick="adjustOngoingReps('\${item.id}', -1)" class="chth-stepper__btn" aria-label="کاهش تکرار">−</button>
              <span class="chth-stepper__input"><span class="roll" data-reps-for="\${item.id}">\${toPersianDigits(currentExerciseReps[item.id])}</span></span>
              <button type="button" onclick="adjustOngoingReps('\${item.id}', 1)" class="chth-stepper__btn" aria-label="افزایش تکرار">+</button>
            </div>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            \${chips}
            <button type="button" onclick="addExtraSet('\${item.id}')" data-chth-tip="افزودن یک ست دیگر به این حرکت" class="set-chip set-chip-add">
              <i data-lucide="plus"></i>
              <span>ست</span>
            </button>
            \${isBarbellExercise(item.id) ? \`
            <button type="button" id="bar-tools-btn-\${item.id}" onclick="toggleBarbellTools('\${item.id}')"
              aria-expanded="\${barbellToolsOpen[item.id] ? 'true' : 'false'}" aria-controls="bar-tools-\${item.id}"
              data-chth-tip="محاسبه وزنه‌ها و ست‌های گرم کردن" class="set-chip">
              <i data-lucide="calculator"></i>
              <span>وزنه‌ها</span>
            </button>\` : ''}
          </div>
          <div id="bar-tools-\${item.id}" class="\${barbellToolsOpen[item.id] ? '' : 'hidden'} pt-3 divider-top"></div>
        </div>
      \`;
      refreshBarbellTools(item.id);
      lucide.createIcons();
    }

    // Planned routine exercises merged with whatever has been logged this session
    function buildOngoingItems() {
      if (!activeSession) return [];
      const exMap = new Map();

      (activeSession.planned_exercises || []).forEach(pe => {
        exMap.set(pe.exercise_id, {
          id: pe.exercise_id,
          name_fa: pe.name_fa || pe.exercise_name_fa || 'حرکت تمرینی',
          name_en: pe.name_en || pe.exercise_name_en || '',
          gif_url: pe.gif_url || pe.exercise_gif_url || '',
          category_fa: pe.category_fa || pe.exercise_category_fa || '',
          target_sets: Number(pe.target_sets || pe.sets) || 4,
          target_reps: Number(pe.target_reps || pe.reps) || 10,
          rest_seconds: Number(pe.rest_seconds) || 60,
          superset_next: !!Number(pe.superset_next),
          logs: []
        });
      });

      // Sets queued offline show as logged until they reach the server
      (activeSession.set_logs || []).forEach(log => {
        if (!exMap.has(log.exercise_id)) {
          exMap.set(log.exercise_id, {
            id: log.exercise_id,
            name_fa: log.exercise_name_fa,
            name_en: log.exercise_name_en,
            gif_url: log.exercise_gif_url,
            category_fa: log.exercise_category_fa,
            target_sets: 3,
            target_reps: 10,
            rest_seconds: 60,
            logs: []
          });
        }
        exMap.get(log.exercise_id).logs.push(log);
      });

      return Array.from(exMap.values());
    }

    // Render Ongoing Workout
    function renderActiveWorkoutTodoList() {
      if (!activeSession) return;

      document.getElementById('active-session-title').innerText = activeSession.title || 'تمرین در حال انجام';
      document.getElementById('active-session-volume').innerText = toPersianDigits(activeSession.total_volume_kg || 0);

      const listContainer = document.getElementById('active-exercises-list');
      const exercisesArray = buildOngoingItems();
      loadProgressionFor(exercisesArray);

      if (exercisesArray.length === 0) {
        listContainer.innerHTML = '<div class="card-glass">' + kitEmpty({
          icon: 'dumbbell',
          title: 'هنوز حرکتی در این جلسه نیست',
          text: 'با دکمه «افزودن حرکت» حرکات دلخواه را اضافه کنید.',
          action: { label: 'افزودن حرکت به تمرین', onclick: 'openAddExerciseToSessionModal()' },
        }) + '</div>';
        closeExerciseSheet();
        lucide.createIcons();
        return;
      }

      let totalPlannedSets = 0;
      let totalCompletedSets = 0;
      const doneExerciseIds = new Set();
      const ringOffsets = {};

      const renderedItems = exercisesArray.map((item, exIdx) => {
        const { totalSets, completedSetsCount, isAllDone } = getOngoingItemSets(item);
        totalPlannedSets += totalSets;
        totalCompletedSets += completedSetsCount;
        ringOffsets[item.id] = setRingOffset(completedSetsCount, totalSets);

        if (isAllDone) doneExerciseIds.add(item.id);
        const justDone = isAllDone && lastDoneExerciseIds !== null && !lastDoneExerciseIds.has(item.id);

        return renderOngoingExerciseItem(item, exIdx, justDone);
      }).join('');
      lastDoneExerciseIds = doneExerciseIds;
      lastRingOffsets = ringOffsets;

      listContainer.innerHTML = \`<div class="ex-list">\${renderedItems}</div>\`;

      // Rings render at their new fill; play the fill from where it was
      listContainer.querySelectorAll('.set-ring .chth-ring__arc[data-ring-from]').forEach(c => {
        c.animate(
          [{ strokeDashoffset: c.dataset.ringFrom }, { strokeDashoffset: c.dataset.ringTo }],
          { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
        );
      });

      Object.keys(barbellToolsOpen).forEach(refreshBarbellTools);
      renderExerciseSheetControls();

      // Update Overall Progress Bar
      const percent = totalPlannedSets > 0 ? Math.round((totalCompletedSets / totalPlannedSets) * 100) : 0;
      document.getElementById('todo-progress-text').innerText = \`پیشرفت تمرین: \${toPersianDigits(totalCompletedSets)} از \${toPersianDigits(totalPlannedSets)} ست انجام شد\`;
      document.getElementById('todo-progress-percent').innerText = toPersianDigits(percent) + '٪';
      document.getElementById('todo-progress-bar').style.width = percent + '%';

      lucide.createIcons();
    }

    // Inside a superset, go straight to the next move; rest comes after the last one
    function restAfterSet(planned) {
      if (planned && Number(planned.superset_next)) {
        showNotification('سوپرست: بدون استراحت سراغ حرکت بعدی برو', 'info');
        return;
      }
      startRestTimer(planned?.rest_seconds || 60);
    }

    function addExtraSet(exerciseId) {
      extraSetsCount[exerciseId] = (extraSetsCount[exerciseId] || 0) + 1;
      renderActiveWorkoutTodoList();
    }

    async function toggleSetCheckbox(exerciseId, setNum, logId) {
      if (!activeSession) return;

      if (logId) {
        // Uncheck / delete this set
        await deleteLoggedSet(logId);
      } else {
        // Check / log this set
        const planned = (activeSession.planned_exercises || []).find(pe => pe.exercise_id === exerciseId);
        const weight = currentExerciseWeights[exerciseId] !== undefined ? currentExerciseWeights[exerciseId] : 0;
        const reps = currentExerciseReps[exerciseId] !== undefined ? currentExerciseReps[exerciseId] : (planned?.target_reps || 10);

        await submitLogSet(exerciseId, setNum, reps, weight);
      }
    }

    async function submitLogSet(exerciseId, setNumber, reps = 10, weight = 0) {
      if (!activeSession) return;

      if (currentUser && activeSession.user_id !== 'guest') {
        try {
          // Works offline too: the set is kept on the device and synced later (offlineUi.ts)
          const res = await fetch(\`/api/workouts/\${activeSession.id}/sets\`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              exercise_id: exerciseId,
              set_number: setNumber,
              reps: reps,
              weight_kg: weight,
              rpe: 8
            })
          });

          const data = await res.json();
          if (data.success) {
            activeSession.set_logs = activeSession.set_logs || [];
            const setLog = data.set_log || data.log;
            const existingIdx = activeSession.set_logs.findIndex(s => s.exercise_id === exerciseId && s.set_number === setNumber);
            if (existingIdx >= 0) {
              activeSession.set_logs[existingIdx] = setLog;
            } else {
              activeSession.set_logs.push(setLog);
            }

            // Recalculate total volume
            activeSession.total_volume_kg = activeSession.set_logs.reduce((sum, s) => sum + (s.weight_kg * s.reps), 0);

            if (data.is_pr || data.isPr) {
              confetti({ colors: PLATE_COLORS, particleCount: 80, spread: 50, origin: { y: 0.7 } });
              showNotification('🏆 رکورد شخصی جدید ثبت شد (PR)!', 'success');
            } else if (data.is_e1rm_pr) {
              showNotification('📈 رکورد تخمینی جدید (۱RM) ثبت شد!', 'success');
            }

            const planned = (activeSession.planned_exercises || []).find(pe => pe.exercise_id === exerciseId);
            renderActiveWorkoutTodoList();
            restAfterSet(planned);
          } else {
            showNotification(data.error || 'خطا در ثبت ست', 'error');
          }
        } catch (e) {
          showNotification('خطا در ارتباط با سرور', 'error');
        }
      } else {
        // Guest Set Logging in LocalStorage
        activeSession.set_logs = activeSession.set_logs || [];
        const planned = (activeSession.planned_exercises || []).find(pe => pe.exercise_id === exerciseId);
        const exFromCatalog = (exercisesCache || []).find(e => e.id === exerciseId);

        const setLog = {
          id: 'guest-set-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
          session_id: activeSession.id,
          exercise_id: exerciseId,
          exercise_name_fa: planned?.name_fa || exFromCatalog?.name_fa || 'حرکت تمرینی',
          exercise_name_en: planned?.name_en || exFromCatalog?.name_en || '',
          exercise_gif_url: planned?.gif_url || exFromCatalog?.gif_url || '',
          exercise_category_fa: planned?.category_fa || exFromCatalog?.category_fa || '',
          set_number: setNumber,
          reps: reps,
          weight_kg: weight,
          rpe: 8,
          is_pr: false
        };

        const existingIdx = activeSession.set_logs.findIndex(s => s.exercise_id === exerciseId && s.set_number === setNumber);
        if (existingIdx >= 0) {
          activeSession.set_logs[existingIdx] = setLog;
        } else {
          activeSession.set_logs.push(setLog);
        }

        activeSession.total_volume_kg = activeSession.set_logs.reduce((sum, s) => sum + (s.weight_kg * s.reps), 0);
        localStorage.setItem('jesm_guest_active_session', JSON.stringify(activeSession));

        renderActiveWorkoutTodoList();
        restAfterSet(planned);
      }
    }

    async function deleteLoggedSet(setId) {
      if (!activeSession) return;

      const confirmed = await showConfirmDialog({
        title: 'حذف ست تمرین',
        message: 'آیا مایلید این ست ثبت‌شده را حذف کنید؟',
        confirmText: 'حذف ست',
        color: 'rose',
        icon: 'trash-2'
      });
      if (!confirmed) return;

      if (currentUser && activeSession.user_id !== 'guest') {
        try {
          const res = await fetch(\`/api/workouts/\${activeSession.id}/sets/\${setId}\`, {
            method: 'DELETE'
          });
          const data = await res.json();
          if (data.success) {
            activeSession.set_logs = (activeSession.set_logs || []).filter(s => s.id !== setId);
            activeSession.total_volume_kg = activeSession.set_logs.reduce((sum, s) => sum + (s.weight_kg * s.reps), 0);
            showNotification('ست مورد نظر حذف شد', 'info');
            renderActiveWorkoutTodoList();
          }
        } catch (e) {
          showNotification('خطا در حذف ست', 'error');
        }
      } else {
        // Guest Set Deletion
        activeSession.set_logs = (activeSession.set_logs || []).filter(s => s.id !== setId);
        activeSession.total_volume_kg = activeSession.set_logs.reduce((sum, s) => sum + (s.weight_kg * s.reps), 0);
        localStorage.setItem('jesm_guest_active_session', JSON.stringify(activeSession));
        showNotification('ست مورد نظر حذف شد', 'info');
        renderActiveWorkoutTodoList();
      }
    }

    async function finishActiveWorkout() {
      if (!activeSession) return;

      const totalSets = (activeSession.set_logs || []).length;
      if (totalSets === 0) {
        const forceFinish = await showConfirmDialog({
          title: 'پایان تمرین بدون ثبت ست',
          message: 'هنوز هیچ ستی برای این تمرین ثبت نکرده‌اید. آیا مایل به پایان تمرین هستید؟',
          confirmText: 'پایان تمرین',
          color: 'amber',
          icon: 'alert-triangle'
        });
        if (!forceFinish) return;
      } else {
        const confirmed = await showConfirmDialog({
          title: 'پایان و ذخیره نهایی تمرین',
          message: \`آفرین قهرمان! شما \${toPersianDigits(totalSets)} ست با حجم کل \${toPersianDigits(activeSession.total_volume_kg || 0)} کیلوگرم را به پایان رساندید. آیا تمرین ثبت نهایی شود؟\`,
          confirmText: 'ثبت و پایان تمرین',
          color: 'emerald',
          icon: 'trophy'
        });
        if (!confirmed) return;
      }

      const finishedSnapshot = JSON.parse(JSON.stringify(activeSession));
      if (currentUser && activeSession.user_id !== 'guest') {
        try {
          const res = await fetch(\`/api/workouts/\${activeSession.id}/finish\`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notes: '' })
          });
          const data = await res.json();
          if (data.success) {
            confetti({ colors: PLATE_COLORS, particleCount: 150, spread: 80, origin: { y: 0.6 } });
            showWorkoutRecap(finishedSnapshot);
            showNotification(data.offline ? 'خسته نباشید! تمرین روی این دستگاه ذخیره شد و پس از اتصال همگام می‌شود.' : 'خسته نباشید! جلسه تمرین با موفقیت ذخیره شد.', 'success');
            if (activeTimerInterval) {
              clearInterval(activeTimerInterval);
              activeTimerInterval = null;
            }
            stopRestTimer();
            activeSession = null;
            showActiveWorkoutInDashboard(false);
            await loadDashboardData();
          }
        } catch (e) {
          showNotification('خطا در ثبت نهایی تمرین', 'error');
        }
      } else {
        // Guest Workout Finish
        confetti({ colors: PLATE_COLORS, particleCount: 150, spread: 80, origin: { y: 0.6 } });
        const history = JSON.parse(localStorage.getItem('guest_workout_history') || '[]');
        history.unshift({
          ...activeSession,
          end_time: new Date().toISOString(),
          duration_seconds: Math.floor((Date.now() - new Date(activeSession.start_time).getTime()) / 1000)
        });
        localStorage.setItem('guest_workout_history', JSON.stringify(history.slice(0, 30)));
        localStorage.removeItem('jesm_guest_active_session');

        if (activeTimerInterval) {
          clearInterval(activeTimerInterval);
          activeTimerInterval = null;
        }
        stopRestTimer();
        activeSession = null;
        sessionPlannedExercises = [];
        extraSetsCount = {};
        barbellToolsOpen = {};
        warmupDone = {};
        currentExerciseWeights = {};
        currentExerciseReps = {};
        autoSeededInputs.clear();
        lastSessionSets = {};
        progressionRequested.clear();
        showActiveWorkoutInDashboard(false);
        showNotification('خسته نباشید! جلسه تمرین با موفقیت ذخیره شد.', 'success');
        showWorkoutRecap(finishedSnapshot);
        await loadDashboardData();
      }
    }

    async function discardActiveWorkout() {
      if (!activeSession) return;

      const confirmed = await showConfirmDialog({
        title: 'لغو و حذف جلسه تمرین',
        message: 'آیا مطمئن هستید که می‌خواهید جلسه تمرین فعلی را لغو و تمام ست‌های ثبت شده در آن را پاک کنید؟ این عملیات غیرقابل بازگشت است.',
        confirmText: 'بله، لغو تمرین',
        color: 'rose',
        icon: 'trash-2'
      });
      if (!confirmed) return;

      if (currentUser && activeSession.user_id !== 'guest') {
        try {
          const sessionId = activeSession.id;
          await fetch(\`/api/workouts/\${sessionId}/discard\`, { method: 'POST' });
        } catch (e) {}
      } else {
        localStorage.removeItem('jesm_guest_active_session');
      }

      if (activeTimerInterval) {
        clearInterval(activeTimerInterval);
        activeTimerInterval = null;
      }
      stopRestTimer();
      activeSession = null;
      sessionPlannedExercises = [];
      extraSetsCount = {};
      barbellToolsOpen = {};
      warmupDone = {};
      currentExerciseWeights = {};
      currentExerciseReps = {};
      showActiveWorkoutInDashboard(false);
      showNotification('جلسه تمرین با موفقیت لغو شد', 'info');
      await loadDashboardData();
    }

    // --- Rest Timer Floating Controls ---
    let restTimerEndTimeout = null;
    let restTimerHideTimeout = null;

    function paintRestRing(seconds, { instant = false } = {}) {
      const svgPath = document.getElementById('rest-timer-svg-path');
      if (!svgPath) return;
      const percent = restTotalSeconds > 0 ? Math.max(0, Math.min(100, (seconds / restTotalSeconds) * 100)) : 0;
      if (instant) {
        // Refill without draining backwards through the transition
        svgPath.style.transition = 'none';
        svgPath.style.strokeDasharray = percent + ' 100';
        svgPath.getBoundingClientRect();
        svgPath.style.transition = '';
      } else {
        svgPath.style.strokeDasharray = percent + ' 100';
      }
    }

    function startRestTimer(seconds = 60) {
      if (restTimerInterval) clearInterval(restTimerInterval);
      clearTimeout(restTimerEndTimeout);
      clearTimeout(restTimerHideTimeout);

      restTotalSeconds = seconds;
      restRemainingSeconds = seconds;

      const overlay = document.getElementById('rest-timer-overlay');
      const textEl = document.getElementById('rest-timer-seconds');
      const svgPath = document.getElementById('rest-timer-svg-path');

      if (!overlay || !textEl || !svgPath) return;

      // Above an open dialog too (the movement card), where it stays usable
      if (window.chthShell && window.chthShell.float) window.chthShell.float(overlay);
      overlay.classList.remove('hidden', 'is-leaving');
      paintRestRing(seconds, { instant: true });

      function tick() {
        textEl.innerText = toPersianDigits(restRemainingSeconds);
        paintRestRing(restRemainingSeconds);

        if (restRemainingSeconds <= 0) {
          clearInterval(restTimerInterval);
          playChime();
          restTimerEndTimeout = setTimeout(() => stopRestTimer(), 1000);
        }
        restRemainingSeconds--;
      }

      tick();
      restTimerInterval = setInterval(tick, 1000);
    }

    function adjustRestTimer(delta) {
      restRemainingSeconds = Math.max(0, restRemainingSeconds + delta);
      restTotalSeconds = Math.max(restRemainingSeconds, restTotalSeconds + delta);
      const textEl = document.getElementById('rest-timer-seconds');
      if (textEl) textEl.innerText = toPersianDigits(restRemainingSeconds);
      paintRestRing(restRemainingSeconds, { instant: true });
    }

    function stopRestTimer() {
      if (restTimerInterval) clearInterval(restTimerInterval);
      clearTimeout(restTimerEndTimeout);
      const overlay = document.getElementById('rest-timer-overlay');
      if (!overlay || overlay.classList.contains('hidden')) return;
      // Slide back down to the edge it came from, then remove it from layout
      overlay.classList.add('is-leaving');
      clearTimeout(restTimerHideTimeout);
      restTimerHideTimeout = setTimeout(() => {
        overlay.classList.add('hidden');
        overlay.classList.remove('is-leaving');
      }, 150);
    }

    // ============================================================================
    // SAME-PAGE INLINE PROGRAM BUILDER & MOVEMENT SELECTOR
    // ============================================================================
    function addMovementToInlineProgram(exerciseId) {
      const ex = exercisesCache.find(e => e.id === exerciseId);
      if (!ex) return;

      const existing = draftProgramExercises.find(i => i.exercise_id === exerciseId);
      if (existing) {
        showNotification(\`حرکت «\${ex.name_fa}» قبلاً به برنامه اضافه شده است\`, 'warning');
        return;
      }

      draftProgramExercises.push({
        exercise_id: ex.id,
        name_fa: ex.name_fa,
        name_en: ex.name_en,
        gif_url: ex.gif_url,
        target_sets: 4,
        target_reps: 10,
        rest_seconds: 60,
        superset_next: false
      });

      renderInlineDraftExercises();
      showNotification(\`حرکت «\${ex.name_fa}» به برنامه تمرینی در بالای صفحه اضافه شد\`, 'success');
      
      const builderCard = document.getElementById('inline-program-builder-card');
      if (builderCard) {
        builderCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    function renderInlineDraftExercises() {
      const container = document.getElementById('inline-draft-exercises-list');
      const badge = document.getElementById('builder-count-badge');
      const navBadge = document.getElementById('nav-draft-count-badge');
      const mobBadge = document.getElementById('nav-m-draft-badge');
      const actions = document.getElementById('inline-builder-actions');

      if (!container) return;

      const count = draftProgramExercises.length;
      if (badge) badge.innerText = toPersianDigits(count) + ' حرکت انتخاب شده';
      
      if (count > 0) {
        if (navBadge) { navBadge.classList.remove('hidden'); navBadge.innerText = toPersianDigits(count); }
        if (mobBadge) mobBadge.classList.remove('hidden');
        if (actions) actions.classList.remove('hidden');
      } else {
        if (navBadge) navBadge.classList.add('hidden');
        if (mobBadge) mobBadge.classList.add('hidden');
        if (actions) actions.classList.add('hidden');
        container.innerHTML = \`
          <div id="inline-empty-hint" class="chth-empty chth-empty--compact">
            <p class="chth-empty__title">هنوز حرکتی اضافه نشده</p>
            <p class="chth-empty__text">از فهرست حرکات، حرکت‌ها را به برنامه اضافه کن.</p>
          </div>
        \`;
        return;
      }

      // The last exercise has nothing to link to
      draftProgramExercises[count - 1].superset_next = false;

      container.innerHTML = draftProgramExercises.map((item, idx) => \`
        <div class="card-glass-subtle p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="flex flex-col shrink-0">
              <button type="button" onclick="moveDraftMovement(\${idx}, -1)" \${idx === 0 ? 'disabled' : ''} class="chth-btn chth-btn--icon-sm chth-btn--ghost h-5 disabled:opacity-30" aria-label="انتقال به بالا">
                <i data-lucide="chevron-up" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" onclick="moveDraftMovement(\${idx}, 1)" \${idx === count - 1 ? 'disabled' : ''} class="chth-btn chth-btn--icon-sm chth-btn--ghost h-5 disabled:opacity-30" aria-label="انتقال به پایین">
                <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
              </button>
            </div>
            <span class="chth-badge chth-badge--accent w-6 justify-center shrink-0">\${toPersianDigits(idx + 1)}</span>
            \${item.gif_url ? \`<img src="\${item.gif_url}" class="thumb w-10 h-10" alt="">\` : \`<div class="icon-box icon-box-emerald w-10 h-10 shrink-0"><i data-lucide="dumbbell" class="w-4 h-4"></i></div>\`}
            <div class="min-w-0 truncate">
              <h5 class="font-bold text-white text-xs truncate">
                <span>\${escapeHtml(item.name_fa)}</span>
                \${item.name_en ? \`<span dir="ltr" class="text-10 text-zinc-400 font-normal mr-1">(\${escapeHtml(item.name_en)})</span>\` : ''}
              </h5>
            </div>
          </div>

          <!-- Sets & Reps Digital Counters + Delete Button (Guaranteed Same Line) -->
          <div class="flex items-center flex-wrap justify-end gap-2 shrink-0 self-end sm:self-auto">
            
            <!-- Sets Counter -->
            <div class="chth-stepper">
              <span class="chth-stepper__label">ست</span>
              <button type="button" onclick="adjustDraftSets(\${idx}, -1)" class="chth-stepper__btn" aria-label="کاهش ست">−</button>
              <span class="chth-stepper__input">\${toPersianDigits(item.target_sets || 4)}</span>
              <button type="button" onclick="adjustDraftSets(\${idx}, 1)" class="chth-stepper__btn" aria-label="افزایش ست">+</button>
            </div>

            <!-- Reps Counter -->
            <div class="chth-stepper">
              <span class="chth-stepper__label">تکرار</span>
              <button type="button" onclick="adjustDraftReps(\${idx}, -1)" class="chth-stepper__btn" aria-label="کاهش تکرار">−</button>
              <span class="chth-stepper__input">\${toPersianDigits(item.target_reps || 10)}</span>
              <button type="button" onclick="adjustDraftReps(\${idx}, 1)" class="chth-stepper__btn" aria-label="افزایش تکرار">+</button>
            </div>

            <!-- Rest Counter (seconds, 15s steps) -->
            <div class="chth-stepper">
              <span class="chth-stepper__label">استراحت</span>
              <button type="button" onclick="adjustDraftRest(\${idx}, -15)" class="chth-stepper__btn" aria-label="کاهش استراحت">−</button>
              <span class="chth-stepper__input">\${toPersianDigits(item.rest_seconds || 60)}</span>
              <span class="chth-stepper__unit">ث</span>
              <button type="button" onclick="adjustDraftRest(\${idx}, 15)" class="chth-stepper__btn" aria-label="افزایش استراحت">+</button>
            </div>

            <!-- Delete Button -->
            <button type="button" onclick="removeDraftMovement(\${idx})" aria-label="حذف از برنامه" data-chth-tip="حذف از برنامه" class="chth-btn chth-btn--icon-sm chth-btn--icon-danger">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>

        </div>
        \${idx < count - 1 ? \`
        <div class="flex justify-center -my-1">
          <button type="button" onclick="toggleDraftSuperset(\${idx})" aria-pressed="\${item.superset_next ? 'true' : 'false'}" class="chth-badge \${item.superset_next ? 'chth-badge--accent' : 'chth-badge--neutral'} cursor-pointer">
            <i data-lucide="link-2" class="w-3 h-3"></i>
            <span>\${item.superset_next ? 'سوپرست با حرکت بعد' : 'اتصال سوپرست'}</span>
          </button>
        </div>\` : ''}
      \`).join('');

      lucide.createIcons();
    }

    function adjustDraftSets(idx, delta) {
      if (draftProgramExercises[idx]) {
        draftProgramExercises[idx].target_sets = Math.max(1, Math.min(20, (Number(draftProgramExercises[idx].target_sets) || 4) + delta));
        renderInlineDraftExercises();
      }
    }

    function adjustDraftReps(idx, delta) {
      if (draftProgramExercises[idx]) {
        draftProgramExercises[idx].target_reps = Math.max(1, Math.min(100, (Number(draftProgramExercises[idx].target_reps) || 10) + delta));
        renderInlineDraftExercises();
      }
    }

    function adjustDraftRest(idx, delta) {
      if (draftProgramExercises[idx]) {
        draftProgramExercises[idx].rest_seconds = Math.max(15, Math.min(600, (Number(draftProgramExercises[idx].rest_seconds) || 60) + delta));
        renderInlineDraftExercises();
      }
    }

    function toggleDraftSuperset(idx) {
      if (draftProgramExercises[idx] && idx < draftProgramExercises.length - 1) {
        draftProgramExercises[idx].superset_next = !draftProgramExercises[idx].superset_next;
        renderInlineDraftExercises();
      }
    }

    function moveDraftMovement(idx, delta) {
      const target = idx + delta;
      if (target < 0 || target >= draftProgramExercises.length) return;
      [draftProgramExercises[idx], draftProgramExercises[target]] = [draftProgramExercises[target], draftProgramExercises[idx]];
      renderInlineDraftExercises();
    }

    function removeDraftMovement(idx) {
      draftProgramExercises.splice(idx, 1);
      renderInlineDraftExercises();
    }

    function resetDraftProgram() {
      draftProgramExercises = [];
      document.getElementById('inline-routine-title').value = '';
      document.getElementById('inline-routine-desc').value = '';
      setBuilderEditMode(null);
      renderInlineDraftExercises();
    }

    function clearDraftProgram() {
      resetDraftProgram();
      showNotification('پیش‌نویس برنامه پاکسازی شد', 'info');
    }

    function setBuilderEditMode(routineId) {
      editingRoutineId = routineId;
      const heading = document.getElementById('builder-heading');
      const saveLabel = document.getElementById('builder-save-label');
      if (heading) heading.innerText = routineId ? 'ویرایش برنامه' : 'طراحی برنامه';
      if (saveLabel) saveLabel.innerText = routineId ? 'ذخیره تغییرات' : 'ذخیره برنامه';
      document.getElementById('builder-cancel-edit')?.classList.toggle('hidden', !routineId);
      document.getElementById('builder-actions-spacer')?.classList.toggle('hidden', !!routineId);
    }

    async function getSavedRoutines() {
      if (currentUser) {
        const res = await fetch('/api/routines');
        const data = await res.json();
        return data.routines || [];
      }
      return JSON.parse(localStorage.getItem('guest_routines') || '[]');
    }

    async function editRoutine(routineId) {
      let routine = null;
      try {
        routine = (await getSavedRoutines()).find(r => r.id === routineId);
      } catch (e) {}
      if (!routine) {
        showNotification('برنامه تمرینی یافت نشد', 'error');
        return;
      }

      if (draftProgramExercises.length > 0 && editingRoutineId !== routineId) {
        const confirmed = await showConfirmDialog({
          title: 'جایگزینی پیش‌نویس',
          message: 'پیش‌نویس فعلی با این برنامه جایگزین می‌شود. ادامه می‌دهید؟',
          confirmText: 'ویرایش برنامه',
          color: 'amber',
          icon: 'pencil'
        });
        if (!confirmed) return;
      }

      draftProgramExercises = (routine.exercises || []).map(ex => ({
        exercise_id: ex.exercise_id || ex.id,
        name_fa: ex.name_fa || ex.exercise_name_fa || ex.name_en || 'حرکت تمرینی',
        name_en: ex.name_en || ex.exercise_name_en || '',
        gif_url: ex.gif_url,
        target_sets: Number(ex.target_sets || ex.sets) || 4,
        target_reps: Number(ex.target_reps || ex.reps) || 10,
        rest_seconds: Number(ex.rest_seconds) || 60,
        superset_next: !!Number(ex.superset_next)
      }));
      document.getElementById('inline-routine-title').value = routine.title || '';
      document.getElementById('inline-routine-desc').value = routine.description || '';
      setBuilderEditMode(routineId);
      renderInlineDraftExercises();

      if (!document.getElementById('tab-movements')?.classList.contains('hidden')) {
        document.getElementById('inline-program-builder-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        switchTab('movements');
      }
      showNotification('برای افزودن حرکت، از بانک حرکات پایین صفحه انتخاب کنید', 'info');
    }

    function routinePayload(routine, title) {
      return {
        title,
        description: routine.description || '',
        exercises: (routine.exercises || []).map(ex => ({
          exercise_id: ex.exercise_id || ex.id,
          target_sets: Number(ex.target_sets || ex.sets) || 4,
          target_reps: Number(ex.target_reps || ex.reps) || 10,
          rest_seconds: Number(ex.rest_seconds) || 60,
          superset_next: !!Number(ex.superset_next)
        }))
      };
    }

    async function duplicateRoutine(routineId) {
      let routine = null;
      try {
        routine = (await getSavedRoutines()).find(r => r.id === routineId);
      } catch (e) {}
      if (!routine) {
        showNotification('برنامه تمرینی یافت نشد', 'error');
        return;
      }

      const suffix = ' (کپی)';
      const title = Array.from(routine.title || '').slice(0, ${TEXT_LIMITS.title} - suffix.length).join('') + suffix;
      try {
        const res = await fetch('/api/routines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(routinePayload(routine, title))
        });
        const data = await res.json();
        if (!data.success || !data.routine) {
          showNotification(data.error || 'خطا در ساخت کپی', 'error');
          return;
        }
        if (!currentUser) {
          const local = JSON.parse(localStorage.getItem('guest_routines') || '[]');
          // Keep the source's exercise details: the guest server copy can't be re-read later.
          local.unshift({ ...data.routine, exercises: data.routine.exercises?.length ? data.routine.exercises : routine.exercises });
          localStorage.setItem('guest_routines', JSON.stringify(local));
        }
        showNotification(\`کپی «\${title}» ساخته شد\`, 'success');
        loadRoutines();
        loadDashboardRoutines();
      } catch (e) {
        showNotification('خطا در ساخت کپی', 'error');
      }
    }

    // After signing in, move routines built as a guest into the account (oldest first to keep order).
    async function migrateGuestRoutines() {
      let local = [];
      try { local = JSON.parse(localStorage.getItem('guest_routines') || '[]'); } catch (e) {}
      if (!Array.isArray(local) || local.length === 0) return;

      const remaining = [];
      let moved = 0;
      for (const routine of [...local].reverse()) {
        try {
          const res = await fetch('/api/routines', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(routinePayload(routine, routine.title))
          });
          if (res.ok) { moved++; continue; }
        } catch (e) {}
        remaining.unshift(routine);
      }

      if (remaining.length) localStorage.setItem('guest_routines', JSON.stringify(remaining));
      else localStorage.removeItem('guest_routines');
      if (moved) {
        showNotification(\`\${toPersianDigits(moved)} برنامه از حالت مهمان به حساب شما منتقل شد\`, 'success');
        loadRoutines();
        loadDashboardRoutines();
      }
    }

    function cancelRoutineEdit() {
      resetDraftProgram();
      showNotification('ویرایش لغو شد', 'info');
    }

    async function saveInlineProgram() {
      const titleInput = document.getElementById('inline-routine-title');
      const descInput = document.getElementById('inline-routine-desc');

      const title = titleInput?.value.trim();
      const desc = descInput?.value.trim();

      if (!title) {
        showNotification('لطفاً نام برنامه تمرینی را وارد کنید', 'warning');
        titleInput?.focus();
        return;
      }

      if (draftProgramExercises.length === 0) {
        showNotification('حداقل یک حرکت به برنامه اضافه کنید', 'warning');
        return;
      }

      // Guests always POST: their edit becomes a fresh server copy so share links show the new version.
      const isUpdate = !!(editingRoutineId && currentUser);
      try {
        const res = await fetch(isUpdate ? '/api/routines/' + encodeURIComponent(editingRoutineId) : '/api/routines', {
          method: isUpdate ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            description: desc,
            exercises: draftProgramExercises.map(item => ({
              exercise_id: item.exercise_id,
              target_sets: item.target_sets,
              target_reps: item.target_reps,
              rest_seconds: item.rest_seconds || 60,
              superset_next: !!item.superset_next
            }))
          })
        });

        const data = await res.json();
        if (data.success && data.routine) {
          if (!currentUser) {
            const localRoutines = JSON.parse(localStorage.getItem('guest_routines') || '[]');
            const fullRoutine = {
              ...data.routine,
              exercises: (data.routine.exercises && data.routine.exercises.length > 0)
                ? data.routine.exercises
                : draftProgramExercises.map(d => ({
                    exercise_id: d.exercise_id || d.id,
                    name_fa: d.name_fa,
                    name_en: d.name_en,
                    gif_url: d.gif_url,
                    target_sets: Number(d.target_sets) || 4,
                    target_reps: Number(d.target_reps) || 10,
                    rest_seconds: Number(d.rest_seconds) || 60,
                    superset_next: d.superset_next ? 1 : 0
                  }))
            };
            const editedIdx = editingRoutineId ? localRoutines.findIndex(r => r.id === editingRoutineId) : -1;
            if (editedIdx >= 0) localRoutines[editedIdx] = fullRoutine;
            else localRoutines.unshift(fullRoutine);
            localStorage.setItem('guest_routines', JSON.stringify(localRoutines));
          }
          showNotification(editingRoutineId
            ? \`تغییرات برنامه «\${title}» ذخیره شد\`
            : \`برنامه «\${title}» با موفقیت ساخته شد و آماده اشتراک است!\`, 'success');
          resetDraftProgram();
          loadRoutines();
          loadDashboardRoutines();
        } else {
          showNotification(data.error || 'خطا در ذخیره برنامه', 'error');
        }
      } catch (e) {
        showNotification('خطا در ذخیره برنامه', 'error');
      }
    }

    // --- Routine Manager (Works for Authenticated & Guest Clients) ---
    async function loadRoutines() {
      const grid = document.getElementById('routines-grid');
      if (!grid) return;

      let routines = [];
      try {
        if (currentUser) {
          const res = await fetch('/api/routines');
          const data = await res.json();
          routines = data.routines || [];
        } else {
          routines = JSON.parse(localStorage.getItem('guest_routines') || '[]');
        }
      } catch (e) {
        routines = JSON.parse(localStorage.getItem('guest_routines') || '[]');
      }

      if (routines.length === 0) {
        grid.innerHTML = '<div class="col-span-full card-glass">' + kitEmpty({
          icon: 'clipboard-list',
          title: 'هنوز برنامه‌ای نساخته‌اید',
          text: 'حرکت‌ها را انتخاب کن و برنامه‌ی خودت را بساز، یا از برنامه‌های پیشنهادی شروع کن.',
          compact: true,
        }) + '</div>';
        lucide.createIcons();
        return;
      }

      grid.innerHTML = routines.map(r => \`
        <div class="card-glass-interactive p-4 space-y-3 flex flex-col justify-between">
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-3">
              <h3 class="font-bold text-sm text-white min-w-0 text-wrap-safe">\${userText(r.title)}</h3>
              <span class="chth-badge chth-badge--accent shrink-0">
                \${toPersianDigits(r.exercises ? r.exercises.length : 0)} حرکت
              </span>
            </div>
            \${r.description ? \`<p class="text-xs text-zinc-400 text-wrap-safe">\${userText(r.description)}</p>\` : ''}

            <div class="space-y-1 pt-1">
              \${(r.exercises || []).map((ex, i) => {
                const nameFa = ex.name_fa || ex.exercise_name_fa || ex.name_en || ex.exercise_name_en || 'حرکت تمرینی';
                const sets = Number(ex.target_sets || ex.sets) || 4;
                const reps = Number(ex.target_reps || ex.reps) || 10;
                return \`
                <div class="card-glass-subtle px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                  <span class="text-zinc-200 font-medium min-w-0">\${toPersianDigits(i + 1)}. \${escapeHtml(nameFa)}\${Number(ex.superset_next) ? ' <i data-lucide="link-2" class="w-3 h-3 inline text-accent" aria-label="سوپرست با حرکت بعد"></i>' : ''}</span>
                  <span class="text-zinc-400 font-mono text-11 shrink-0">\${toPersianDigits(sets)}×\${toPersianDigits(reps)} · \${toPersianDigits(Number(ex.rest_seconds) || 60)}ث</span>
                </div>
              \`;}).join('')}
            </div>
          </div>

          <!-- Routine Bottom Action Controls -->
          <div class="pt-3 divider-top flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <button onclick="shareRoutine(this.dataset.id, this.dataset.title)" data-id="\${escapeHtml(r.id)}" data-title="\${escapeHtml(r.title)}" aria-label="اشتراک‌گذاری این برنامه" data-chth-tip="اشتراک‌گذاری این برنامه" class="chth-btn chth-btn--secondary chth-btn--icon-sm">
                <i data-lucide="share-2" class="w-4 h-4"></i>
              </button>
              <button onclick="editRoutine(this.dataset.id)" data-id="\${escapeHtml(r.id)}" aria-label="ویرایش برنامه" data-chth-tip="ویرایش برنامه" class="chth-btn chth-btn--secondary chth-btn--icon-sm">
                <i data-lucide="pencil" class="w-4 h-4"></i>
              </button>
              <button onclick="duplicateRoutine(this.dataset.id)" data-id="\${escapeHtml(r.id)}" aria-label="ساخت کپی از برنامه" data-chth-tip="ساخت کپی از برنامه" class="chth-btn chth-btn--secondary chth-btn--icon-sm">
                <i data-lucide="copy" class="w-4 h-4"></i>
              </button>
              <button onclick="deleteRoutine('\${r.id}')" aria-label="حذف برنامه" data-chth-tip="حذف برنامه" class="chth-btn chth-btn--icon-sm chth-btn--icon-danger">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
              </button>
            </div>

            <button onclick="startRoutineWorkout('\${r.id}')" class="chth-btn chth-btn--primary chth-btn--sm">
              <i data-lucide="play" class="w-3.5 h-3.5 fill-current"></i>
              <span>اجرای برنامه</span>
            </button>
          </div>
        </div>
      \`).join('');

      lucide.createIcons();
    }

    async function deleteRoutine(routineId) {
      const confirmed = await showConfirmDialog({
        title: 'حذف برنامه تمرینی',
        message: 'آیا مایلید این برنامه تمرینی را حذف کنید؟',
        confirmText: 'حذف برنامه',
        color: 'rose',
        icon: 'trash-2'
      });
      if (!confirmed) return;

      if (currentUser) {
        try {
          const res = await fetch('/api/routines/' + encodeURIComponent(routineId), { method: 'DELETE' });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            showNotification(data.error || 'خطا در حذف برنامه', 'error');
            return;
          }
        } catch (e) {
          showNotification('خطا در حذف برنامه', 'error');
          return;
        }
      } else {
        let guestRoutines = JSON.parse(localStorage.getItem('guest_routines') || '[]');
        guestRoutines = guestRoutines.filter(r => r.id !== routineId);
        localStorage.setItem('guest_routines', JSON.stringify(guestRoutines));
      }

      if (editingRoutineId === routineId) resetDraftProgram();
      showNotification('برنامه حذف شد', 'info');
      loadRoutines();
      loadDashboardRoutines();
    }

    // --- Movements Grid & Cards With High-Performance Progressive Rendering ---
    let exerciseRenderLimit = 24;
    let exerciseSearchTimeout = null;
    let exercisesRenderedOnce = false;

    async function loadExercises() {
      try {
        const res = await fetch('/api/exercises');
        const data = await res.json();
        exercisesCache = data.exercises || [];
        renderExercisesGrid();
      } catch (err) {}
    }

    function renderExercisesGrid() {
      const grid = document.getElementById('exercises-grid');
      if (!grid) return;
      exercisesRenderedOnce = true;
      const query = (document.getElementById('exercise-search-input')?.value || '').toLowerCase().trim();

      const filtered = exercisesCache.filter(ex => {
        const matchCategory = currentMuscleFilter === 'all' || ex.category === currentMuscleFilter;
        const matchEquip = currentEquipmentFilter === 'all' || ex.equipment === currentEquipmentFilter;
        const matchQuery = !query || 
          ex.name_fa.toLowerCase().includes(query) || 
          ex.name_en.toLowerCase().includes(query) ||
          ex.target_muscles.toLowerCase().includes(query);
        return matchCategory && matchEquip && matchQuery;
      });

      if (filtered.length === 0) {
        grid.innerHTML = \`
          <div class="col-span-full py-12 text-center text-zinc-400">
            <svg class="w-8 h-8 mx-auto text-zinc-600 mb-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="m13.5 8.5-5 5"/><path d="m8.5 8.5 5 5"/></svg>
            <p class="text-xs">حرکتی با این مشخصات یافت نشد.</p>
          </div>
        \`;
        return;
      }

      const visible = filtered.slice(0, exerciseRenderLimit);
      const hasMore = filtered.length > exerciseRenderLimit;

      const cardsHtml = visible.map(ex => \`
        <div class="card-glass-interactive overflow-hidden group flex flex-col justify-between" style="content-visibility: auto; contain-intrinsic-size: 380px;">
          
          <!-- Exercise Thumbnail with Category & Equipment Badges -->
          <div class="relative \${ex.gif_url ? 'bg-white' : ''} aspect-video border-b border-[color:var(--color-line)] flex items-center justify-center overflow-hidden">
            \${ex.gif_url ? \`<img 
              src="\${ex.gif_url}" 
              loading="lazy" 
              decoding="async"
              alt="\${escapeHtml(ex.name_fa)}" 
              class="w-full h-full object-contain"
              onerror="this.src='https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/Barbell_Bench_Press_-_Medium_Grip/0.jpg'"
            >\` : renderExerciseMuscleMap(ex)}
            <span class="absolute top-2 right-2 chth-badge chth-badge--overlay">
              \${ex.category_fa}
            </span>
            <span class="absolute top-2 left-2 chth-badge chth-badge--overlay">
              \${ex.equipment_fa}
            </span>
          </div>

          <!-- Movement Info & Step-by-Step Guidance Directly on the Card (No Popups) -->
          <div class="p-4 space-y-3 flex-1 flex flex-col justify-between">
            <div class="space-y-2.5">
              
              <!-- Names Side-by-Side -->
              <div>
                <h4 class="font-bold text-sm text-white flex items-baseline gap-1.5 flex-wrap">
                  <span>\${escapeHtml(ex.name_fa)}</span>
                  \${ex.name_en ? \`<span dir="ltr" class="text-11 text-zinc-400 font-normal">(\${escapeHtml(ex.name_en)})</span>\` : ''}
                </h4>
              </div>

              <!-- Muscles Info -->
              <div class="text-12 text-zinc-400 leading-relaxed card-glass-subtle p-2.5 space-y-1">
                <p><span class="text-accent font-medium">عضله اصلی:</span> <span class="text-zinc-200">\${ex.target_muscles}</span></p>
                \${ex.secondary_muscles ? \`<p><span class="text-zinc-400 font-medium">عضلات کمکی:</span> <span class="text-zinc-300">\${ex.secondary_muscles}</span></p>\` : ''}
              </div>

              <!-- Step-by-Step Guidance Box Directly on Card -->
              <details class="text-12 text-zinc-300 card-glass-subtle p-2.5 group/guide">
                <summary class="cursor-pointer font-semibold text-white text-xs flex items-center justify-between select-none">
                  <span class="flex items-center gap-1.5">
                    <svg class="w-3.5 h-3.5 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                    <span>راهنمای اجرای حرکت</span>
                  </span>
                  <svg class="w-3.5 h-3.5 transition group-open/guide:rotate-180 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                </summary>
                <div class="pt-2 text-zinc-300 whitespace-pre-line leading-relaxed divider-top mt-2 max-h-36 overflow-y-auto pr-1" \${ex.instructions_fa ? '' : 'dir="ltr"'}>\${ex.instructions_fa || ex.instructions_en || ''}</div>
              </details>
            </div>

            <!-- Card Bottom Action: Add to Program -->
            <div class="pt-2 divider-top">
              <button onclick="addMovementToInlineProgram('\${ex.id}')" class="chth-btn chth-btn--primary chth-btn--md w-full">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                <span>افزودن به برنامه</span>
              </button>
            </div>
          </div>
        </div>
      \`).join('');

      const loadMoreBtn = hasMore ? \`
        <div class="col-span-full pt-4 flex justify-center">
          <button onclick="loadMoreExercises()" class="chth-btn chth-btn--secondary chth-btn--md">
            <span>نمایش حرکات بیشتر (\${toPersianDigits(filtered.length - exerciseRenderLimit)} حرکت دیگر)</span>
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>
          </button>
        </div>
      \` : '';

      grid.innerHTML = cardsHtml + loadMoreBtn;
    }

    function loadMoreExercises() {
      exerciseRenderLimit += 24;
      renderExercisesGrid();
    }

    function setMuscleFilter(cat) {
      currentMuscleFilter = cat || 'all';
      exerciseRenderLimit = 24;
      const sel = document.getElementById('muscle-filter-select');
      if (sel && sel.value !== currentMuscleFilter) {
        sel.value = currentMuscleFilter;
      }
      renderExercisesGrid();
    }

    function setEquipmentFilter(eq) {
      currentEquipmentFilter = eq || 'all';
      exerciseRenderLimit = 24;
      const sel = document.getElementById('equipment-filter-select');
      if (sel && sel.value !== currentEquipmentFilter) {
        sel.value = currentEquipmentFilter;
      }
      renderExercisesGrid();
    }

    function handleExerciseSearch() {
      clearTimeout(exerciseSearchTimeout);
      exerciseSearchTimeout = setTimeout(() => {
        exerciseRenderLimit = 24;
        renderExercisesGrid();
      }, 120);
    }

    // --- Active Workout Helpers ---
    function openAddExerciseToSessionModal() {
      openKitDialog('add-to-workout-modal');
      filterModalExercises();
      lucide.createIcons();
    }

    function closeAddExerciseModal() {
      closeKitDialog('add-to-workout-modal');
    }

    function filterModalExercises() {
      const q = (document.getElementById('modal-add-search')?.value || '').toLowerCase().trim();
      const list = document.getElementById('modal-exercises-list');

      const filtered = exercisesCache.filter(e => 
        !q || e.name_fa.toLowerCase().includes(q) || e.name_en.toLowerCase().includes(q)
      );

      // The library has 1,300+ movements; show the first matches and let search narrow it down
      list.innerHTML = filtered.slice(0, 60).map(ex => \`
        <div class="card-glass-subtle p-2.5 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            \${ex.gif_url ? \`<img src="\${ex.gif_url}" class="thumb w-9 h-9" alt="">\` : \`<div class="icon-box icon-box-emerald w-9 h-9 shrink-0"><i data-lucide="dumbbell" class="w-4 h-4"></i></div>\`}
            <div>
              <h5 class="font-bold text-xs text-white">\${escapeHtml(ex.name_fa)}</h5>
              <p dir="ltr" class="text-10 text-zinc-400 text-right">\${escapeHtml(ex.name_en)}</p>
            </div>
          </div>
          <button onclick="addSelectedExToWorkout('\${ex.id}')" class="chth-btn chth-btn--primary chth-btn--sm">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
            <span>افزودن</span>
          </button>
        </div>
      \`).join('');
      lucide.createIcons();
    }

    async function addSelectedExToWorkout(exId) {
      closeAddExerciseModal();
      if (!activeSession) return;
      
      const ex = (exercisesCache || []).find(e => e.id === exId);
      if (ex) {
        activeSession.planned_exercises = activeSession.planned_exercises || [];
        if (!activeSession.planned_exercises.some(pe => pe.exercise_id === exId)) {
          activeSession.planned_exercises.push({
            exercise_id: ex.id,
            name_fa: ex.name_fa,
            name_en: ex.name_en,
            gif_url: ex.gif_url,
            category_fa: ex.category_fa,
            target_sets: 3,
            target_reps: 10,
            rest_seconds: 60
          });
        }
      }

      if (!currentUser || activeSession.user_id === 'guest') {
        localStorage.setItem('jesm_guest_active_session', JSON.stringify(activeSession));
      }

      renderActiveWorkoutTodoList();
      showNotification('حرکت با موفقیت به جلسه تمرین افزوده شد', 'success');
    }

    // --- Calendar and Progress Tracker Hub (Weekly, Monthly, 3-Month) ---
    let currentCalendarView = 'weekly';
    let cachedVolumeProgression = [];

    async function switchCalendarView(view) {
      currentCalendarView = view;
      ['weekly', 'monthly', '3month'].forEach(v => {
        const btn = document.getElementById('cal-btn-' + v);
        if (btn) {
          btn.classList.toggle('is-active', v === view);
          btn.setAttribute('aria-selected', String(v === view));
        }
      });

      const days = view === 'weekly' ? 7 : (view === 'monthly' ? 30 : 90);
      await loadVolumeProgressionChart(days);
      renderCalendarProgressWidget();
    }

    async function loadDashboardCalendarAndProgress() {
      const days = currentCalendarView === 'weekly' ? 7 : (currentCalendarView === 'monthly' ? 30 : 90);
      await loadVolumeProgressionChart(days);
      renderCalendarProgressWidget();
    }

    function renderCalendarProgressWidget() {
      const calContainer = document.getElementById('cal-view-container');
      if (!calContainer) return;

      const volumeMap = new Map();
      let totalVolumeSum = 0;
      cachedVolumeProgression.forEach(item => {
        volumeMap.set(item.date, item.volume);
        totalVolumeSum += (item.volume || 0);
      });

      const daysCount = currentCalendarView === 'weekly' ? 7 : (currentCalendarView === 'monthly' ? 30 : 90);
      const dayList = [];
      let activeWorkoutsCount = 0;

      for (let i = daysCount - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dayNum = String(d.getDate()).padStart(2, '0');
        const dateStr = y + '-' + m + '-' + dayNum;

        const vol = volumeMap.get(dateStr) || 0;
        const isToday = (i === 0);
        if (vol > 0) activeWorkoutsCount++;

        dayList.push({
          date: d,
          dateStr: dateStr,
          volume: vol,
          isToday: isToday
        });
      }

      const userTargetWeekly = Number(currentProfile?.target_weekly_workouts) || 4;
      if (currentUser) renderHeroBarbell(dayList.slice(-7).filter(d => d.volume > 0).length, userTargetWeekly);
      const subtitleEl = document.getElementById('cal-period-subtitle');
      const labelEl = document.getElementById('cal-progress-label');
      const percentEl = document.getElementById('cal-progress-percent');
      const barEl = document.getElementById('cal-progress-bar');
      const detailsEl = document.getElementById('cal-progress-details');
      const volumeEl = document.getElementById('cal-period-volume');
      const chartTitleEl = document.getElementById('chart-timeframe-title');

      if (currentCalendarView === 'weekly') {
        const percent = Math.min(100, Math.round((activeWorkoutsCount / userTargetWeekly) * 100));
        if (subtitleEl) subtitleEl.innerText = '۷ روز اخیر (هفته جاری)';
        if (labelEl) labelEl.innerText = 'پیشرفت هدف هفتگی';
        if (percentEl) percentEl.innerText = toPersianDigits(percent) + '٪';
        if (barEl) barEl.style.width = percent + '%';
        if (detailsEl) detailsEl.innerText = toPersianDigits(activeWorkoutsCount) + ' از ' + toPersianDigits(userTargetWeekly) + ' جلسه تمرین هدف انجام شد';
        if (volumeEl) volumeEl.innerText = 'حجم: ' + toPersianDigits(Math.round(totalVolumeSum).toLocaleString('fa-IR')) + ' kg';
        if (chartTitleEl) chartTitleEl.innerText = 'نمودار بار تمرینی ۷ روز اخیر';

        const dayNamesFa = ['۱ش', '۲ش', '۳ش', '۴ش', '۵ش', 'جمعه', 'شنبه'];

        calContainer.innerHTML = \`
          <div class="grid grid-cols-7 gap-1.5 md:gap-2 pt-1">
            \${dayList.map(item => {
              const dObj = item.date;
              const dayName = dayNamesFa[dObj.getDay()];
              const dayNum = toPersianDigits(dObj.toLocaleDateString('fa-IR', { day: 'numeric', month: 'short' }));
              const hasWorkout = item.volume > 0;
              const isToday = item.isToday;

              if (hasWorkout) {
                return \`
                  <div class="day-tile is-done">
                    <span class="text-11 font-bold text-accent">\${dayName}</span>
                    <div class="w-6 h-6 rounded-full bg-accent text-on-accent flex items-center justify-center">
                      <i data-lucide="check" class="w-3.5 h-3.5 stroke-[3]"></i>
                    </div>
                    <span class="text-10 font-mono font-bold text-accent">\${toPersianDigits(Math.round(item.volume / 100) / 10)}k</span>
                  </div>
                \`;
              } else if (isToday) {
                return \`
                  <div class="day-tile is-today">
                    <span class="text-11 font-bold text-white">\${dayName}</span>
                    <span class="chth-badge chth-badge--accent">امروز</span>
                    <span class="text-10 text-zinc-400">\${dayNum}</span>
                  </div>
                \`;
              } else {
                return \`
                  <div class="day-tile is-empty">
                    <span class="text-11 font-medium text-zinc-400">\${dayName}</span>
                    <div class="w-2 h-2 rounded-full bg-muted"></div>
                    <span class="text-10 text-zinc-500">\${dayNum}</span>
                  </div>
                \`;
              }
            }).join('')}
          </div>
        \`;
      } else if (currentCalendarView === 'monthly') {
        const monthlyTarget = userTargetWeekly * 4;
        const percent = Math.min(100, Math.round((activeWorkoutsCount / monthlyTarget) * 100));
        if (subtitleEl) subtitleEl.innerText = '۳۰ روز گذشته';
        if (labelEl) labelEl.innerText = 'تداوم تمرین در ۳۰ روز گذشته';
        if (percentEl) percentEl.innerText = toPersianDigits(percent) + '٪';
        if (barEl) barEl.style.width = percent + '%';
        if (detailsEl) detailsEl.innerText = toPersianDigits(activeWorkoutsCount) + ' جلسه تمرین در ۳۰ روز اخیر (هدف ماهانه: ' + toPersianDigits(monthlyTarget) + ' جلسه)';
        if (volumeEl) volumeEl.innerText = 'حجم ماهانه: ' + toPersianDigits((totalVolumeSum / 1000).toFixed(1)) + ' تن';
        if (chartTitleEl) chartTitleEl.innerText = 'نمودار بار تمرینی ۳۰ روز گذشته';

        calContainer.innerHTML = \`
          <div class="space-y-2 pt-1">
            <div class="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
              \${dayList.map(item => {
                const dayNum = toPersianDigits(item.date.toLocaleDateString('fa-IR', { day: 'numeric' }));
                const hasWorkout = item.volume > 0;
                const isToday = item.isToday;

                if (hasWorkout) {
                  return \`
                    <div title="\${item.dateStr}: \${toPersianDigits(item.volume)} kg" class="day-tile day-tile-sm is-done">
                      <span class="text-11 font-bold text-white font-mono">\${dayNum}</span>
                      <span class="w-1.5 h-1.5 rounded-full bg-accent"></span>
                    </div>
                  \`;
                } else if (isToday) {
                  return \`
                    <div title="امروز: هنوز ثبت نشده" class="day-tile day-tile-sm is-today">
                      <span class="text-11 font-bold text-accent font-mono">\${dayNum}</span>
                      <span class="text-10 text-zinc-400">امروز</span>
                    </div>
                  \`;
                } else {
                  return \`
                    <div class="day-tile day-tile-sm is-empty">
                      <span class="text-11 font-mono text-zinc-500">\${dayNum}</span>
                      <span class="w-1 h-1 rounded-full bg-muted"></span>
                    </div>
                  \`;
                }
              }).join('')}
            </div>
          </div>
        \`;
      } else {
        // 3-Month View (90 Days)
        const seasonTarget = userTargetWeekly * 12;
        const percent = Math.min(100, Math.round((activeWorkoutsCount / seasonTarget) * 100));
        if (subtitleEl) subtitleEl.innerText = '۳ ماه گذشته (فصلی)';
        if (labelEl) labelEl.innerText = 'ماتریس پایداری و پشتکار ۳ ماهه (۹۰ روز)';
        if (percentEl) percentEl.innerText = toPersianDigits(percent) + '٪';
        if (barEl) barEl.style.width = percent + '%';
        if (detailsEl) detailsEl.innerText = toPersianDigits(activeWorkoutsCount) + ' روز فعال تمرینی از ۹۰ روز گذشته (هدف فصل: ' + toPersianDigits(seasonTarget) + ' جلسه)';
        if (volumeEl) volumeEl.innerText = 'حجم کل فصل: ' + toPersianDigits((totalVolumeSum / 1000).toFixed(1)) + ' تن';
        if (chartTitleEl) chartTitleEl.innerText = 'نمودار بار تمرینی ۳ ماه اخیر';

        calContainer.innerHTML = \`
          <div class="space-y-3 pt-1">
            <div class="well-sunken flex flex-wrap gap-1 items-center justify-center p-3 max-h-36 overflow-y-auto">
              \${dayList.map(item => {
                const vol = item.volume || 0;
                let bgClass = 'heat-0';
                if (vol > 0 && vol < 4000) {
                  bgClass = 'heat-1';
                } else if (vol >= 4000 && vol < 12000) {
                  bgClass = 'heat-2';
                } else if (vol >= 12000) {
                  bgClass = 'heat-3';
                }

                return \`
                  <div 
                    title="\${item.dateStr} | حجم: \${toPersianDigits(vol)} kg" 
                    class="heat-cell \${bgClass}"
                  ></div>
                \`;
              }).join('')}
            </div>

            <div class="flex items-center justify-between text-10 text-zinc-400 px-1">
              <span>کمتر</span>
              <div class="flex items-center gap-1">
                <span class="heat-cell heat-0"></span>
                <span class="heat-cell heat-1"></span>
                <span class="heat-cell heat-2"></span>
                <span class="heat-cell heat-3"></span>
              </div>
              <span>بیشتر</span>
            </div>
          </div>
        \`;
      }

      lucide.createIcons();
    }

    // --- Hero Barbell: weekly goal as plates loaded on a bar ---
    // Heaviest plates sit closest to the collar, like a real loaded bar (25 red, 20 blue, 15 yellow, 10 green, 5 white)
    const PLATE_COLORS = ['#DE4A3A', '#3D7BE0', '#F0C33C', '#45A56A', '#E9E7E2'];
    const BARBELL_PLATES = [
      { h: 84, fill: 'var(--plate-red)' },
      { h: 78, fill: 'var(--plate-blue)' },
      { h: 70, fill: 'var(--plate-yellow)' },
      { h: 62, fill: 'var(--plate-green)' },
      { h: 52, fill: 'var(--plate-white)' },
      { h: 44, fill: 'var(--plate-white)' },
      { h: 38, fill: 'var(--plate-white)' }
    ];

    function renderHeroBarbell(done, target) {
      const wrap = document.getElementById('hero-barbell');
      if (!wrap) return;
      target = Math.max(1, Math.min(BARBELL_PLATES.length, target || 4));
      const loaded = Math.min(done, target);
      const W = 360, H = 100, cy = H / 2;
      const plateW = 13, gap = 3;
      const collarL = 118, collarR = W - 118;
      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + toPersianDigits(done) + ' از ' + toPersianDigits(target) + ' جلسه این هفته">';
      svg += '<rect class="bar" x="4" y="' + (cy - 3) + '" width="' + (W - 8) + '" height="6" rx="3"/>';
      svg += '<rect class="bar" x="' + (collarL + 6) + '" y="' + (cy - 5) + '" width="' + (collarR - collarL - 12) + '" height="10" rx="2" opacity=".55"/>';
      for (let i = 0; i < target; i++) {
        const p = BARBELL_PLATES[i];
        const offset = i * (plateW + gap);
        const xl = collarL - plateW - offset;
        const xr = collarR + offset;
        const y = cy - p.h / 2;
        if (i < loaded) {
          const delay = (i * 0.08).toFixed(2) + 's';
          [xl, xr].forEach(x => {
            svg += '<rect class="plate" style="animation-delay:' + delay + '" x="' + x + '" y="' + y + '" width="' + plateW + '" height="' + p.h + '" rx="3" fill="' + p.fill + '"/>';
          });
        } else {
          [xl, xr].forEach(x => {
            svg += '<rect class="slot" x="' + (x + 0.75) + '" y="' + (y + 0.75) + '" width="' + (plateW - 1.5) + '" height="' + (p.h - 1.5) + '" rx="3"/>';
          });
        }
      }
      svg += '<rect class="collar" x="' + (collarL) + '" y="' + (cy - 11) + '" width="6" height="22" rx="1.5"/>';
      svg += '<rect class="collar" x="' + (collarR - 6) + '" y="' + (cy - 11) + '" width="6" height="22" rx="1.5"/>';
      svg += '</svg>';
      wrap.innerHTML = svg;

      const doneEl = document.getElementById('barbell-done');
      const targetEl = document.getElementById('barbell-target');
      if (doneEl) doneEl.innerText = toPersianDigits(done);
      if (targetEl) targetEl.innerText = toPersianDigits(target);
    }

    function countSessionsInLastDays(dates, days) {
      const cutoff = new Date();
      cutoff.setHours(0, 0, 0, 0);
      cutoff.setDate(cutoff.getDate() - (days - 1));
      const seen = new Set();
      dates.forEach(d => {
        const dt = new Date(d);
        if (!isNaN(dt) && dt >= cutoff) seen.add(dt.toDateString());
      });
      return seen.size;
    }

    // --- Volume Progression Chart (7 / 30 / 90 Days) ---
    async function loadVolumeProgressionChart(days = 7) {
      try {
        const res = await fetch('/api/analytics/volume-progression?days=' + days);
        const json = await res.json();
        const data = json.data || [];
        cachedVolumeProgression = data;

        const ctx = document.getElementById('volumeChart');
        if (!ctx) return;

        const labels = data.map(d => {
          const parts = d.date.split('-');
          return toPersianDigits(parts[1] + '/' + parts[2]);
        });
        const volumes = data.map(d => d.volume);

        if (volumeChartInstance) {
          volumeChartInstance.destroy();
        }

        const c = chartColors();
        const gridColor = c.grid;
        const tickColor = c.tick;

        volumeChartInstance = new Chart(ctx, {
          type: 'line',
          data: {
            labels: labels.length > 0 ? labels : ['بدون سابقه'],
            datasets: [{
              label: 'حجم تمرین (کیلوگرم)',
              data: volumes.length > 0 ? volumes : [0],
              borderColor: c.line,
              backgroundColor: c.fill,
              borderWidth: 2,
              fill: true,
              tension: 0.3,
              pointBackgroundColor: c.line,
              pointRadius: days === 90 ? 2 : (days === 30 ? 3 : 5)
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false }
            },
            scales: {
              x: {
                grid: { color: gridColor },
                ticks: { color: tickColor, font: { family: 'Vazirmatn' } }
              },
              y: {
                grid: { color: gridColor },
                ticks: { color: tickColor, font: { family: 'Vazirmatn' } }
              }
            }
          }
        });
      } catch (e) {}
    }

    function renderRecentWorkouts(workouts) {
      const container = document.getElementById('dash-recent-workouts');
      if (!workouts || workouts.length === 0) {
        container.innerHTML = kitEmpty({ icon: 'activity', title: 'هنوز تمرینی ثبت نشده است.', compact: true });
        lucide.createIcons();
        return;
      }

      container.innerHTML = workouts.slice(0, 3).map(w => {
        const dateStr = new Date(w.start_time).toLocaleDateString('fa-IR');
        const durationMin = Math.round(w.duration_seconds / 60);
        return \`
          <div class="card-glass-subtle p-3 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="icon-box icon-box-emerald w-9 h-9 shrink-0">
                <i data-lucide="check" class="w-4 h-4"></i>
              </div>
              <div class="min-w-0">
                <h4 class="font-bold text-xs md:text-sm text-white text-wrap-safe">\${userText(w.title)}</h4>
                <p class="text-10 text-zinc-400">\${dateStr} • \${toPersianDigits(durationMin)} دقیقه</p>
              </div>
            </div>
            <div class="text-left shrink-0">
              <span class="text-xs font-mono font-bold text-accent whitespace-nowrap">\${formatKg(w.total_volume_kg)} kg</span>
              <p class="text-10 text-zinc-400">\${toPersianDigits(w.set_logs ? w.set_logs.length : 0)} ست</p>
            </div>
          </div>
        \`;
      }).join('');
      lucide.createIcons();
    }

    async function loadDashboardRoutines() {
      try {
        let routines = [];
        let plan = {};
        try { plan = JSON.parse(localStorage.getItem(WP_CACHE_KEY) || '{}') || {}; } catch (e) {}
        if (currentUser) {
          const [res, planRes] = await Promise.all([
            fetch('/api/routines'),
            fetch('/api/profile/weekly-plan').catch(() => null)
          ]);
          if (res.ok) {
            const data = await res.json();
            routines = data.routines || [];
          }
          if (planRes && planRes.ok) {
            const planData = await planRes.json().catch(() => ({}));
            if (planData.plan) plan = planData.plan;
          }
        } else {
          routines = JSON.parse(localStorage.getItem('guest_routines') || '[]');
        }

        // Routines scheduled for today in the weekly plan come first
        const todayIds = (plan[String(wpWeekdayIndex(new Date()))] || []).map(String);
        const isToday = r => todayIds.includes(String(r.id));
        routines = [...routines.filter(isToday), ...routines.filter(r => !isToday(r))];

        const list = document.getElementById('dash-routines-list');
        if (!list) return;

        if (routines.length === 0) {
          list.innerHTML = '<p class="text-xs text-zinc-500 py-3 text-center">برنامه‌ای تعریف نشده است.</p>';
          return;
        }

        list.innerHTML = routines.slice(0, 3).map(r => \`
          <div class="card-glass-subtle p-3 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <h4 class="font-bold text-xs text-white text-wrap-safe">\${userText(r.title)}</h4>
              <p class="text-10 text-zinc-400">\${isToday(r) ? '<span class="chth-badge chth-badge--accent ml-1">امروز</span>' : ''}\${toPersianDigits(r.exercises ? r.exercises.length : 0)} حرکت</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button onclick="shareRoutine(this.dataset.id, this.dataset.title)" data-id="\${escapeHtml(r.id)}" data-title="\${escapeHtml(r.title)}" aria-label="اشتراک‌گذاری" data-chth-tip="اشتراک‌گذاری" class="chth-btn chth-btn--secondary chth-btn--icon-sm">
                <i data-lucide="share-2" class="w-3.5 h-3.5"></i>
              </button>
              <button onclick="startRoutineWorkout('\${r.id}')" class="chth-btn chth-btn--primary chth-btn--sm">
                <i data-lucide="play" class="w-3 h-3 fill-current"></i>
                <span>اجرا</span>
              </button>
            </div>
          </div>
        \`).join('');
        lucide.createIcons();
      } catch (e) {}
    }

    // --- Tab 2: History & PRs Logic ---
    // --- History analytics: KPIs + volume columns + muscle bars, scoped by one range filter ---
    const HISTORY_FETCH_LIMIT = 200;
    let historyCache = [];
    let historyRangeDays = 30;

    // Labels come from the API: always set them with textContent
    function vizEl(tag, cls, text) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = text;
      return node;
    }

    function compactFa(n) {
      const v = Math.round(Number(n) || 0);
      const short = (x, suffix) => {
        let txt = x.toFixed(1);
        if (txt.endsWith('.0')) txt = txt.slice(0, -2);
        return toPersianDigits(txt) + suffix;
      };
      if (v >= 1000000) return short(v / 1000000, 'M');
      if (v >= 10000) return toPersianDigits(Math.round(v / 1000)) + 'K';
      if (v >= 1000) return short(v / 1000, 'K');
      return toPersianDigits(v);
    }

    function niceStep(value) {
      if (value <= 0) return 1;
      const exp = Math.pow(10, Math.floor(Math.log10(value)));
      const f = value / exp;
      return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
    }

    function sessionVolumeOf(w) {
      const stored = Number(w.total_volume_kg);
      if (stored > 0) return stored;
      return (w.set_logs || []).reduce((sum, s) => sum + (Number(s.weight_kg) || 0) * (Number(s.reps) || 0), 0);
    }

    function summarizeSessions(list) {
      const totalSeconds = list.reduce((n, w) => n + (Number(w.duration_seconds) || 0), 0);
      return {
        sessions: list.length,
        volume: list.reduce((n, w) => n + sessionVolumeOf(w), 0),
        minutes: list.length ? totalSeconds / list.length / 60 : 0,
        sets: list.reduce((n, w) => n + (w.set_logs || []).length, 0)
      };
    }

    function setHistoryRange(days) {
      historyRangeDays = days;
      [30, 90, 365].forEach(d => {
        const btn = document.getElementById('hist-range-' + d);
        if (!btn) return;
        btn.classList.toggle('is-active', d === days);
        btn.setAttribute('aria-selected', String(d === days));
      });
      renderHistoryAnalytics();
    }

    function renderHistoryAnalytics() {
      if (!document.getElementById('history-analytics')) return;
      const DAY = 86400000;
      const now = Date.now();
      const days = historyRangeDays;
      const curStart = now - days * DAY;
      const prevStart = now - 2 * days * DAY;
      const ts = (w) => new Date(w.start_time).getTime();

      const current = historyCache.filter(w => ts(w) >= curStart);
      const previous = historyCache.filter(w => ts(w) >= prevStart && ts(w) < curStart);
      // Only compare against the previous period when we actually fetched all of it
      const oldest = historyCache.length ? Math.min.apply(null, historyCache.map(ts)) : now;
      const hasPrevious = historyCache.length < HISTORY_FETCH_LIMIT || oldest <= prevStart;

      renderHistoryKpis(current, previous, hasPrevious, days);
      renderVolumeColumns(days);
      renderMuscleBars(current);
    }

    function renderHistoryKpis(current, previous, hasPrevious, days) {
      const box = document.getElementById('hist-kpis');
      if (!box) return;
      const cur = summarizeSessions(current);
      const prev = summarizeSessions(previous);
      const tiles = [
        { key: 'sessions', label: 'جلسات', value: toPersianDigits(cur.sessions), upIsGood: true },
        { key: 'volume', label: 'حجم کل', value: compactFa(cur.volume) + ' kg', upIsGood: true },
        { key: 'minutes', label: 'میانگین مدت', value: toPersianDigits(Math.round(cur.minutes)) + ' دقیقه', upIsGood: null },
        { key: 'sets', label: 'ست‌ها', value: toPersianDigits(cur.sets), upIsGood: true }
      ];

      box.replaceChildren(...tiles.map(tile => {
        const card = vizEl('div', 'stat-tile');
        card.append(vizEl('p', 'stat-label', tile.label), vizEl('p', 'stat-value', tile.value));

        const before = prev[tile.key];
        const after = cur[tile.key];
        if (hasPrevious && before > 0) {
          const pct = Math.round(((after - before) / before) * 100);
          const dir = pct > 0 ? 'up' : (pct < 0 ? 'down' : 'flat');
          const tone = (dir === 'flat' || tile.upIsGood === null) ? 'neutral' : ((dir === 'up') === tile.upIsGood ? 'good' : 'bad');
          const arrow = dir === 'up' ? '↑' : (dir === 'down' ? '↓' : '→');
          const delta = vizEl('p', 'stat-delta');
          delta.append(
            vizEl('span', 'stat-delta-mark is-' + tone, arrow + ' ' + toPersianDigits(Math.abs(pct)) + '٪'),
            vizEl('span', null, 'نسبت به ' + toPersianDigits(days) + ' روز قبل')
          );
          card.append(delta);
        } else {
          card.append(vizEl('p', 'stat-delta', toPersianDigits(days) + ' روز اخیر'));
        }
        return card;
      }));
    }

    function buildVolumeBins(days) {
      const binDays = days <= 90 ? 7 : 28;
      const count = Math.ceil(days / binDays);
      // Bins end with the current Iranian week (weeks start on Saturday)
      const lastEnd = new Date();
      lastEnd.setHours(0, 0, 0, 0);
      lastEnd.setDate(lastEnd.getDate() - ((lastEnd.getDay() + 1) % 7) + 7);

      const bins = [];
      for (let i = count - 1; i >= 0; i--) {
        const start = new Date(lastEnd);
        start.setDate(start.getDate() - (i + 1) * binDays);
        const stop = new Date(start);
        stop.setDate(stop.getDate() + binDays);
        bins.push({
          start, stop, volume: 0, sessions: 0,
          label: start.toLocaleDateString('fa-IR', { day: 'numeric', month: 'short' })
        });
      }
      historyCache.forEach(w => {
        const t = new Date(w.start_time);
        const bin = bins.find(b => t >= b.start && t < b.stop);
        if (bin) {
          bin.volume += sessionVolumeOf(w);
          bin.sessions += 1;
        }
      });
      return { bins, unit: binDays === 7 ? 'هفته' : '۴ هفته' };
    }

    function renderVolumeColumns(days) {
      const host = document.getElementById('hist-volume-chart');
      const tableHost = document.getElementById('hist-volume-table');
      const sub = document.getElementById('hist-volume-sub');
      if (!host || !tableHost) return;

      const { bins, unit } = buildVolumeBins(days);
      if (sub) sub.textContent = 'کیلوگرم در هر ' + unit;

      tableHost.replaceChildren(buildVizTable(
        ['شروع ' + unit, 'حجم (kg)', 'جلسات'],
        bins.map(b => [b.label, Math.round(b.volume).toLocaleString('fa-IR'), toPersianDigits(b.sessions)])
      ));

      const max = Math.max(0, ...bins.map(b => b.volume));
      if (max === 0) {
        host.innerHTML = kitEmpty({ title: 'در این بازه تمرینی ثبت نشده', compact: true });
        return;
      }

      const step = niceStep(max / 4);
      const top = Math.ceil(max / step) * step;
      const chart = vizEl('div', 'vcol');
      chart.setAttribute('dir', 'ltr');
      const plot = vizEl('div', 'vcol-plot');

      for (let v = 0; v <= top + step / 2; v += step) {
        const line = vizEl('div', 'vcol-grid' + (v === 0 ? ' is-base' : ''));
        line.style.bottom = (v / top * 100) + '%';
        line.append(vizEl('span', 'vcol-tick', compactFa(v)));
        plot.append(line);
      }

      const cols = vizEl('div', 'vcol-cols');
      const maxIdx = bins.findIndex(b => b.volume === max);
      const lastIdx = bins.length - 1;
      bins.forEach((b, i) => {
        const col = vizEl('button', 'vcol-col');
        col.type = 'button';
        col.setAttribute('aria-label', unit + ' ' + b.label + ': ' + compactFa(b.volume) + ' کیلوگرم، ' + toPersianDigits(b.sessions) + ' جلسه');
        const bar = vizEl('span', 'vcol-bar');
        bar.style.height = (b.volume / top * 100) + '%';
        // Label only the peak and the latest bin; the axis and tooltip carry the rest
        if (b.volume > 0 && (i === maxIdx || i === lastIdx)) bar.append(vizEl('span', 'vcol-val', compactFa(b.volume)));
        col.append(bar);
        attachVizTooltip(col, bar, compactFa(b.volume) + ' kg', unit + ' ' + b.label + ' · ' + toPersianDigits(b.sessions) + ' جلسه');
        cols.append(col);
      });
      plot.append(cols);

      const axis = vizEl('div', 'vcol-x');
      const every = bins.length > 8 ? Math.ceil(bins.length / 5) : 1;
      bins.forEach((b, i) => {
        const show = i === lastIdx || (i % every === 0 && lastIdx - i >= every);
        axis.append(vizEl('span', null, show ? b.label : ''));
      });

      chart.append(plot, axis);
      host.replaceChildren(chart);
    }

    function renderMuscleBars(current) {
      const host = document.getElementById('hist-muscle-chart');
      const tableHost = document.getElementById('hist-muscle-table');
      if (!host || !tableHost) return;

      const counts = new Map();
      current.forEach(w => (w.set_logs || []).forEach(s => {
        const key = s.exercise_category_fa || 'سایر';
        counts.set(key, (counts.get(key) || 0) + 1);
      }));
      let rows = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      if (rows.length > 7) {
        const rest = rows.slice(6).reduce((n, r) => n + r[1], 0);
        rows = rows.slice(0, 6).concat([['سایر', rest]]);
      }
      const total = rows.reduce((n, r) => n + r[1], 0);
      const share = (n) => toPersianDigits(Math.round(n / total * 100)) + '٪';

      if (!total) {
        host.innerHTML = kitEmpty({ title: 'در این بازه ستی ثبت نشده', compact: true });
        tableHost.replaceChildren();
        return;
      }

      const max = rows[0][1];
      const list = vizEl('div', 'hbar');
      rows.forEach(([name, n]) => {
        const row = vizEl('button', 'hbar-row');
        row.type = 'button';
        row.setAttribute('aria-label', name + ': ' + toPersianDigits(n) + ' ست، ' + share(n));
        const track = vizEl('span', 'hbar-track');
        const bar = vizEl('span', 'hbar-bar');
        bar.style.width = 'calc((100% - 2.75rem) * ' + (n / max) + ')';
        track.append(bar, vizEl('span', 'hbar-val', toPersianDigits(n)));
        row.append(vizEl('span', 'hbar-label', name), track);
        attachVizTooltip(row, bar, toPersianDigits(n) + ' ست', name + ' · ' + share(n) + ' از کل');
        list.append(row);
      });
      host.replaceChildren(list);

      tableHost.replaceChildren(buildVizTable(
        ['عضله', 'ست', 'سهم'],
        rows.map(([name, n]) => [name, toPersianDigits(n), share(n)])
      ));
    }

    function buildVizTable(headers, rows) {
      const table = vizEl('table', 'viz-table');
      const head = vizEl('thead');
      const headRow = vizEl('tr');
      headers.forEach(h => headRow.append(vizEl('th', null, h)));
      head.append(headRow);
      const body = vizEl('tbody');
      rows.forEach(r => {
        const tr = vizEl('tr');
        r.forEach(cell => tr.append(vizEl('td', null, cell)));
        body.append(tr);
      });
      table.append(head, body);
      return table;
    }

    // One tooltip per chart card; the whole column/row is the hit target, keyboard focus shows the same
    function attachVizTooltip(target, mark, value, label) {
      const show = () => {
        const card = target.closest('.viz-card');
        const tip = card && card.querySelector('.viz-tip');
        if (!tip) return;
        tip.replaceChildren(vizEl('strong', null, value), vizEl('span', null, label));
        tip.classList.add('is-visible');
        const c = card.getBoundingClientRect();
        const r = mark.getBoundingClientRect();
        const half = tip.offsetWidth / 2;
        const x = Math.min(Math.max(r.left + r.width / 2 - c.left, half + 8), c.width - half - 8);
        tip.style.left = x + 'px';
        tip.style.top = (r.top - c.top) + 'px';
      };
      const hide = () => {
        const tip = target.closest('.viz-card')?.querySelector('.viz-tip');
        if (tip) tip.classList.remove('is-visible');
      };
      target.addEventListener('pointerenter', show);
      target.addEventListener('focus', show);
      target.addEventListener('pointerleave', hide);
      target.addEventListener('blur', hide);
    }

    // --- Body map (MuscleMap outlines, see NOTICE.md) ---
    // Each muscle's paths live once in a hidden <defs>; every map draws them with <use>,
    // so a card costs a few dozen elements instead of the full path data.
    const BODY_PATHS = ${JSON.stringify(BODY_PATHS)};
    const MUSCLE_FA = {
      'abs': 'شکم', 'adductors': 'نزدیک‌کننده ران', 'biceps': 'جلو بازو', 'calves': 'ساق پا',
      'chest': 'سینه', 'deltoids': 'سرشانه', 'forearm': 'ساعد', 'gluteal': 'سرینی',
      'hamstring': 'پشت ران', 'hip-flexors': 'خم‌کننده ران', 'lower-back': 'فیله کمر',
      'obliques': 'پهلو', 'quadriceps': 'جلو ران', 'serratus': 'دندانه‌ای', 'tibialis': 'ساق جلویی',
      'trapezius': 'کول (ذوزنقه)', 'triceps': 'پشت بازو', 'upper-back': 'زیربغل و پشت'
    };
    const RECOVERY_FA = {
      fatigued: 'خسته', recovering: 'در حال ریکاوری', ready: 'آماده',
      detrained: 'بی‌تمرین', untrained: 'بدون سابقه'
    };

    function ensureBodyMapDefs() {
      if (document.getElementById('bm-defs')) return;
      const svgNs = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNs, 'svg');
      svg.id = 'bm-defs';
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      const defs = document.createElementNS(svgNs, 'defs');
      const addGroup = (id, paths) => {
        const g = document.createElementNS(svgNs, 'g');
        g.id = id;
        paths.forEach(d => {
          const path = document.createElementNS(svgNs, 'path');
          path.setAttribute('d', d);
          g.append(path);
        });
        defs.append(g);
      };
      ['front', 'back'].forEach(view => {
        addGroup('bm-' + view + '-outline', BODY_PATHS[view].outline);
        Object.entries(BODY_PATHS[view].muscles).forEach(([slug, paths]) => addGroup('bm-' + view + '-' + slug, paths));
      });
      svg.append(defs);
      document.body.append(svg);
    }

    // stateOf(slug) -> data-state value ('' leaves the muscle neutral)
    function renderBodyMap(stateOf, { interactive = false, wrapClass = 'bm-pair', label = '' } = {}) {
      ensureBodyMapDefs();
      const views = [['front', 'نمای جلو'], ['back', 'نمای پشت']];
      return \`<div class="\${wrapClass}" \${label ? \`role="img" aria-label="\${label}"\` : ''}>\${views.map(([view, viewLabel]) => \`
        <svg class="bm-svg" viewBox="\${BODY_PATHS[view].viewBox}" \${label ? 'aria-hidden="true"' : \`role="img" aria-label="\${viewLabel}"\`}>
          <use href="#bm-\${view}-outline" class="bm-outline"></use>
          \${Object.keys(BODY_PATHS[view].muscles).map(slug => \`<use href="#bm-\${view}-\${slug}" class="bm-muscle" data-slug="\${slug}" data-state="\${stateOf(slug) || ''}" \${interactive ? 'tabindex="0"' : ''}></use>\`).join('')}
        </svg>\`).join('')}</div>\`;
    }

    function splitMuscles(value) {
      return (value || '').split(',').map(s => s.trim()).filter(Boolean);
    }

    function renderExerciseMuscleMap(ex) {
      const primary = splitMuscles(ex.muscles_primary);
      const secondary = splitMuscles(ex.muscles_secondary);
      const names = primary.concat(secondary).map(m => MUSCLE_FA[m] || m).join('، ');
      return renderBodyMap(
        slug => primary.includes(slug) ? 'primary' : (secondary.includes(slug) ? 'secondary' : ''),
        { wrapClass: 'bm-thumb', label: names ? 'عضلات درگیر: ' + names : ex.name_fa }
      );
    }

    async function loadMuscleMap() {
      const host = document.getElementById('hist-bodymap');
      const tableHost = document.getElementById('hist-bodymap-table');
      if (!host || !tableHost) return;
      try {
        const res = await fetch('/api/analytics/muscles');
        const data = await res.json();
        const muscles = data.muscles || [];
        const bySlug = Object.fromEntries(muscles.map(m => [m.slug, m]));

        host.innerHTML = renderBodyMap(slug => {
          const m = bySlug[slug];
          return m && m.state !== 'untrained' ? m.state : '';
        }, { interactive: true });

        host.querySelectorAll('.bm-muscle').forEach(el => {
          const m = bySlug[el.dataset.slug];
          if (!m) return;
          const detail = m.state === 'untrained'
            ? RECOVERY_FA.untrained
            : \`\${RECOVERY_FA[m.state]} • ریکاوری \${toPersianDigits(m.recoveryPct)}٪ • \${toPersianDigits(m.weeklySets)} ست در ۷ روز\`;
          el.setAttribute('aria-label', MUSCLE_FA[m.slug] + ': ' + detail);
          attachVizTooltip(el, el, MUSCLE_FA[m.slug] || m.slug, detail);
        });

        const order = ['fatigued', 'recovering', 'ready', 'detrained', 'untrained'];
        const rows = muscles
          .slice()
          .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || a.recoveryPct - b.recoveryPct)
          .map(m => [
            MUSCLE_FA[m.slug] || m.slug,
            RECOVERY_FA[m.state],
            m.state === 'untrained' ? '—' : toPersianDigits(m.recoveryPct) + '٪',
            toPersianDigits(m.weeklySets)
          ]);
        tableHost.replaceChildren(buildVizTable(['عضله', 'وضعیت', 'ریکاوری', 'ست در ۷ روز'], rows));
      } catch (e) {}
    }

    async function loadHistoryTab() {
      if (!currentUser) {
        document.getElementById('history-auth-view')?.classList.add('hidden');
        document.getElementById('history-guest-view')?.classList.remove('hidden');
        return;
      }

      document.getElementById('history-auth-view')?.classList.remove('hidden');
      document.getElementById('history-guest-view')?.classList.add('hidden');

      try {
        const resPr = await fetch('/api/analytics/prs');
        const dataPr = await resPr.json();
        const prs = dataPr.prs || [];
        const prsGrid = document.getElementById('prs-grid');

        if (prs.length === 0) {
          prsGrid.innerHTML = kitEmpty({ icon: 'trophy', title: 'هنوز رکوردی ثبت نشده است.', text: 'هر بار وزنه یا تکرار بیشتری بزنی، رکوردت اینجا ثبت می‌شود.', compact: true, className: 'col-span-full' });
          lucide.createIcons();
        } else {
          prsGrid.innerHTML = prs.map(pr => \`
            <div class="card-glass-interactive p-4 flex items-center justify-between gap-3">
              <div class="space-y-1 min-w-0">
                <span class="chth-badge chth-badge--accent">\${escapeHtml(pr.category_fa)}</span>
                <h4 class="font-bold text-xs md:text-sm text-white flex items-baseline gap-x-1.5 flex-wrap">
                  <span>\${escapeHtml(pr.exercise_name_fa)}</span>
                  \${pr.exercise_name_en ? \`<span dir="ltr" class="text-10 text-zinc-400 font-normal">(\${escapeHtml(pr.exercise_name_en)})</span>\` : ''}
                </h4>
              </div>
              <div class="text-left shrink-0">
                <span class="text-base md:text-lg font-black font-mono text-accent whitespace-nowrap">\${formatKg(pr.max_weight_kg)} kg</span>
                <p class="text-10 text-zinc-400">\${toPersianDigits(pr.reps_at_max)} تکرار</p>
                \${pr.est_1rm ? \`<p class="text-10 text-zinc-400 whitespace-nowrap" title="یک تکرار بیشینه تخمینی (فرمول اپلی)">۱RM تخمینی: <span class="font-mono text-zinc-200">\${toPersianDigits(Math.round(pr.est_1rm * 2) / 2)}</span></p>\` : ''}
              </div>
            </div>
          \`).join('');
        }

        const resHistory = await fetch('/api/workouts/history?limit=' + HISTORY_FETCH_LIMIT);
        const dataHistory = await resHistory.json();
        historyCache = dataHistory.history || [];
        renderHistoryAnalytics();
        loadMuscleMap();
        const history = historyCache.slice(0, 50);
        const histContainer = document.getElementById('full-history-list');

        if (history.length === 0) {
          histContainer.innerHTML = kitEmpty({ icon: 'history', title: 'تاریخچه تمرینی وجود ندارد.', text: 'تمرین‌هایی که تمام کنی اینجا می‌آیند.', compact: true });
          lucide.createIcons();
        } else {
          histContainer.innerHTML = history.map(w => {
            const dateStr = new Date(w.start_time).toLocaleDateString('fa-IR');
            const durationMin = Math.round(w.duration_seconds / 60);

            return \`
              <div class="card-glass-subtle p-4 space-y-2.5">
                <div class="flex items-center justify-between gap-3 border-b pb-2 border-[color:var(--line)]">
                  <div class="min-w-0">
                    <h4 class="font-bold text-xs md:text-sm text-white text-wrap-safe">\${userText(w.title)}</h4>
                    <p class="text-10 text-zinc-400">\${dateStr} • \${toPersianDigits(durationMin)} دقیقه</p>
                  </div>
                  <div class="text-left shrink-0">
                    <span class="text-xs md:text-sm font-bold font-mono text-accent whitespace-nowrap">\${formatKg(w.total_volume_kg)} kg</span>
                  </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-1">
                  \${(w.set_logs || []).map(s => \`
                    <div class="card-glass-subtle p-2 text-11 flex items-center justify-between gap-1.5">
                      <span class="text-zinc-300 truncate min-w-0" title="\${escapeHtml(s.exercise_name_fa)}">\${escapeHtml(s.exercise_name_fa)}</span>
                      <span class="font-mono font-bold text-accent whitespace-nowrap shrink-0">\${formatKg(s.weight_kg)}kg × \${toPersianDigits(s.reps)}</span>
                    </div>
                  \`).join('')}
                </div>
              </div>
            \`;
          }).join('');
        }

        lucide.createIcons();
      } catch (e) {
        // Offline or failed: the loading shapes give way to a note
        ['prs-grid', 'full-history-list'].forEach(id => {
          const el = document.getElementById(id);
          if (el && el.querySelector('.chth-skeleton')) {
            el.innerHTML = kitEmpty({ title: 'بارگذاری نشد.', text: 'اتصال اینترنت را بررسی کن و دوباره امتحان کن.', compact: true, className: 'col-span-full' });
          }
        });
      }
    }

    // --- Tab 4: Profile & Goals ---
    async function loadProfileData() {
      if (!currentUser) {
        const guestProfile = JSON.parse(localStorage.getItem('guest_profile') || '{}');
        currentProfile = {
          gender: guestProfile.gender || 'male',
          age: guestProfile.age || 25,
          height_cm: guestProfile.height_cm || 175,
          current_weight_kg: guestProfile.current_weight_kg || 75,
          target_weight_kg: guestProfile.target_weight_kg || 80,
          fitness_goal: guestProfile.fitness_goal || 'hypertrophy',
          fitness_level: guestProfile.fitness_level || 'intermediate',
          target_weekly_workouts: guestProfile.target_weekly_workouts || 4
        };

        const gEl = (id) => document.getElementById(id);
        if (gEl('prof-gender')) gEl('prof-gender').value = currentProfile.gender;
        if (gEl('prof-age')) gEl('prof-age').value = currentProfile.age;
        if (gEl('prof-height')) gEl('prof-height').value = currentProfile.height_cm;
        if (gEl('prof-weight')) gEl('prof-weight').value = currentProfile.current_weight_kg;
        if (gEl('prof-target-weight')) gEl('prof-target-weight').value = currentProfile.target_weight_kg;
        if (gEl('prof-goal')) gEl('prof-goal').value = currentProfile.fitness_goal;
        if (gEl('prof-level')) gEl('prof-level').value = currentProfile.fitness_level;
        if (gEl('prof-weekly-workouts')) gEl('prof-weekly-workouts').value = currentProfile.target_weekly_workouts;

        if (gEl('prof-disp-weight')) gEl('prof-disp-weight').innerText = toPersianDigits(currentProfile.current_weight_kg) + ' kg';
        if (gEl('prof-disp-target')) gEl('prof-disp-target').innerText = toPersianDigits(currentProfile.target_weight_kg) + ' kg';

        const hM = currentProfile.height_cm / 100;
        const bmi = (currentProfile.current_weight_kg / (hM * hM)).toFixed(1);
        if (gEl('prof-disp-bmi')) gEl('prof-disp-bmi').innerText = toPersianDigits(bmi);

        const goalFa = GOAL_TRANSLATIONS[currentProfile.fitness_goal] || 'عضله‌سازی';
        if (gEl('hero-goal-badge')) gEl('hero-goal-badge').innerText = 'هدف: ' + goalFa;

        const guestLogs = JSON.parse(localStorage.getItem('guest_daily_logs') || '[]');
        setCheckinState(guestLogs, currentProfile.current_weight_kg);
        return;
      }

      try {
        const res = await fetch('/api/profile');
        if (!res.ok) return;
        const data = await res.json();
        currentProfile = data.profile;

        document.getElementById('prof-gender').value = currentProfile.gender || 'male';
        document.getElementById('prof-age').value = currentProfile.age || 25;
        document.getElementById('prof-height').value = currentProfile.height_cm || 175;
        document.getElementById('prof-weight').value = currentProfile.current_weight_kg || 75;
        document.getElementById('prof-target-weight').value = currentProfile.target_weight_kg || 80;
        document.getElementById('prof-goal').value = currentProfile.fitness_goal || 'hypertrophy';
        document.getElementById('prof-level').value = currentProfile.fitness_level || 'intermediate';
        document.getElementById('prof-weekly-workouts').value = currentProfile.target_weekly_workouts || 4;

        document.getElementById('prof-disp-weight').innerText = toPersianDigits(currentProfile.current_weight_kg) + ' kg';
        document.getElementById('prof-disp-target').innerText = toPersianDigits(currentProfile.target_weight_kg) + ' kg';

        const hM = currentProfile.height_cm / 100;
        const bmi = (currentProfile.current_weight_kg / (hM * hM)).toFixed(1);
        document.getElementById('prof-disp-bmi').innerText = toPersianDigits(bmi);

        const goalFa = GOAL_TRANSLATIONS[currentProfile.fitness_goal] || 'عضله‌سازی';
        document.getElementById('hero-goal-badge').innerText = 'هدف: ' + goalFa;

        setCheckinState(data.dailyLogs || [], currentProfile.current_weight_kg);

      } catch (err) {}
    }

    async function saveProfileData() {
      const gender = document.getElementById('prof-gender').value;
      const age = parseInt(document.getElementById('prof-age').value) || 25;
      const height = parseFloat(document.getElementById('prof-height').value) || 175;
      const weight = parseFloat(document.getElementById('prof-weight').value) || 75;
      const targetWeight = parseFloat(document.getElementById('prof-target-weight').value) || 80;
      const goal = document.getElementById('prof-goal').value;
      const level = document.getElementById('prof-level').value;
      const weekly = parseInt(document.getElementById('prof-weekly-workouts').value) || 4;

      if (!currentUser) {
        const guestProfile = {
          gender,
          age,
          height_cm: height,
          current_weight_kg: weight,
          target_weight_kg: targetWeight,
          fitness_goal: goal,
          fitness_level: level,
          target_weekly_workouts: weekly
        };
        localStorage.setItem('guest_profile', JSON.stringify(guestProfile));
        showNotification('مشخصات و اهداف ذخیره شدند', 'success');
        await loadProfileData();
        if (typeof loadSmartSuggestions === 'function') {
          await loadSmartSuggestions();
        }
        return;
      }

      try {
        const res = await fetch('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gender,
            age,
            height_cm: height,
            current_weight_kg: weight,
            target_weight_kg: targetWeight,
            fitness_goal: goal,
            fitness_level: level,
            target_weekly_workouts: weekly
          })
        });

        const data = await res.json();
        if (data.success) {
          showNotification('اطلاعات و اهداف با موفقیت بروزرسانی شدند', 'success');
          await loadProfileData();
          if (typeof loadSmartSuggestions === 'function') {
            await loadSmartSuggestions();
          }
        }
      } catch (e) {
        showNotification('خطا در ذخیره اطلاعات پروفایل', 'error');
      }
    }

    // --- Program Share & QR Code Generation ---
    async function shareRoutine(routineId, title) {
      const shareUrl = window.location.origin + '/?share_routine=' + encodeURIComponent(routineId);
      
      // 1. Copy link automatically to clipboard
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(shareUrl);
        } catch (e) {}
      }

      // 2. Show copy notifier toast
      showNotification('✓ لینک برنامه در کلیپ‌بورد کپی شد!', 'success');

      // 3. Open QR Code modal
      const titleElem = document.getElementById('share-qr-title');
      const urlInput = document.getElementById('share-qr-url');
      const imgElem = document.getElementById('share-qr-img');

      if (titleElem) titleElem.innerText = 'برنامه: ' + (title || 'تمرینی');
      if (urlInput) urlInput.value = shareUrl;
      if (imgElem) {
        imgElem.src = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' + encodeURIComponent(shareUrl) + '&margin=1';
      }
      openKitDialog('share-qr-modal');
      lucide.createIcons();
    }

    function closeShareQrModal() {
      closeKitDialog('share-qr-modal');
    }

    async function openSharedRoutinePreview(routineId) {
      try {
        const res = await fetch('/api/routines/share/' + routineId);
        if (!res.ok) {
          showNotification('برنامه تمرینی مورد نظر یافت نشد', 'error');
          return;
        }
        const data = await res.json();
        currentSharedRoutine = data.routine;

        document.getElementById('shared-routine-title').innerText = currentSharedRoutine.title;
        document.getElementById('shared-routine-desc').innerText = currentSharedRoutine.description || '';

        const exContainer = document.getElementById('shared-routine-exercises');
        const exercises = currentSharedRoutine.exercises || [];

        if (exercises.length === 0) {
          exContainer.innerHTML = '<p class="text-xs text-zinc-500">حرکتی در این برنامه ثبت نشده است.</p>';
        } else {
          exContainer.innerHTML = exercises.map((ex, idx) => {
            const nameFa = ex.name_fa || ex.exercise_name_fa || ex.name_en || ex.exercise_name_en || 'حرکت';
            const nameEn = ex.name_en || ex.exercise_name_en || '';
            const sets = Number(ex.target_sets || ex.sets) || 4;
            const reps = Number(ex.target_reps || ex.reps) || 10;
            return \`
            <div class="card-glass-subtle p-2.5 flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                \${ex.gif_url ? \`<img src="\${ex.gif_url}" class="thumb w-9 h-9" alt="">\` : \`<div class="icon-box icon-box-emerald w-9 h-9 shrink-0"><i data-lucide="dumbbell" class="w-4 h-4"></i></div>\`}
                <div>
                  <h6 class="font-bold text-xs text-white flex items-baseline gap-1.5 flex-wrap">
                    <span>\${toPersianDigits(idx + 1)}. \${escapeHtml(nameFa)}</span>
                    \${nameEn ? \`<span dir="ltr" class="text-10 text-zinc-400 font-normal">(\${escapeHtml(nameEn)})</span>\` : ''}
                  </h6>
                </div>
              </div>
              <span class="chth-badge chth-badge--accent font-mono">
                \${toPersianDigits(sets)}×\${toPersianDigits(reps)}
              </span>
            </div>
          \`;}).join('');
        }

        const btnContainer = document.getElementById('shared-import-btn-container');
        if (currentUser) {
          btnContainer.innerHTML = \`
            <button onclick="importRoutine('\${currentSharedRoutine.id}')" class="chth-btn chth-btn--primary chth-btn--md w-full">
              <i data-lucide="plus-circle" class="w-4 h-4"></i>
              <span>افزودن این برنامه به برنامه‌های من</span>
            </button>
          \`;
        } else {
          btnContainer.innerHTML = \`
            <div class="space-y-2">
              <button onclick="importGuestRoutine('\${currentSharedRoutine.id}')" class="chth-btn chth-btn--primary chth-btn--md w-full">
                <i data-lucide="plus-circle" class="w-4 h-4"></i>
                <span>ذخیره در برنامه‌های من</span>
              </button>
              <button onclick="loginAndImportPending('\${currentSharedRoutine.id}')" class="chth-btn chth-btn--secondary chth-btn--md w-full">
                <i data-lucide="log-in" class="w-3.5 h-3.5"></i>
                <span>ورود برای همگام‌سازی ابری</span>
              </button>
            </div>
          \`;
        }

        const startButton = document.createElement('button');
        startButton.type = 'button';
        startButton.className = 'chth-btn chth-btn--primary chth-btn--md w-full mt-2';
        startButton.textContent = 'ذخیره و شروع تمرین';
        startButton.onclick = saveAndStartSharedRoutine;
        btnContainer.appendChild(startButton);
        // However it closes, the ?share_routine= link is done with
        openKitDialog('shared-routine-modal', closeSharedRoutineModal);
        lucide.createIcons();
      } catch (err) {}
    }

    function closeSharedRoutineModal() {
      closeKitDialog('shared-routine-modal');
      if (window.location.search) window.history.replaceState({}, document.title, window.location.pathname);
    }

    function importGuestRoutine(routineId) {
      if (!currentSharedRoutine) return;
      const local = JSON.parse(localStorage.getItem('guest_routines') || '[]');
      if (!local.find(r => r.id === currentSharedRoutine.id)) {
        local.unshift(currentSharedRoutine);
        localStorage.setItem('guest_routines', JSON.stringify(local));
      }
      closeSharedRoutineModal();
      showNotification('برنامه با موفقیت در دستگاه شما ذخیره شد!', 'success');
      loadRoutines();
      loadDashboardRoutines();
      switchTab('movements');
    }

    function loginAndImportPending(routineId) {
      sessionStorage.setItem('pending_import_routine', routineId);
      window.location.href = '/api/auth/login';
    }

    async function importRoutine(routineId) {
      try {
        const res = await fetch('/api/routines/import/' + routineId, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        });
        const data = await res.json();
        if (data.success) {
          closeSharedRoutineModal();
          showNotification(data.message || 'برنامه با موفقیت اضافه شد!', 'success');
          await loadRoutines();
          await loadDashboardRoutines();
          switchTab('movements');
        } else {
          showNotification(data.error || 'خطا در افزودن برنامه', 'error');
        }
      } catch (e) {
        showNotification('خطا در افزودن برنامه به پروفایل', 'error');
      }
    }

    ${renderActivationScript()}
    ${renderShareCardScript()}
    ${renderProgressionScript()}
    ${renderOfflineScript()}
    ${renderInstallScript()}
    ${renderNotifyScript()}
    ${renderAgentsScript()}
    ${renderPresetsClientScript()}

    ${renderWeeklyPlanClientScript()}
    ${renderCheckinClientScript()}
  </script>
</body>
</html>
`;
}
