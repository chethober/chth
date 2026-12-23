# Gym UI Components (`@chth/ui/gym`)

Typed React components ported from `apps/gym/src/frontend` under issue #13. Uses the zinc product accent with amber highlight & focus ring, Vazirmatn typography, Persian digits in `fa`, Jalali dates, 24-hour times, logical CSS properties only, reduced-motion support, and WCAG AA contrast in both light and dark themes.

`landingUi.ts` and `agentsUi.ts` are intentionally excluded.

## Imports

```tsx
import {
  GymTopNavbar,
  GymMobileBottomNav,
  GymWeeklyPlanGrid,
  GymMuscleMap,
  GymCheckinModal,
  GymShareCard,
  GymInstallBanner,
  suggestNextSet,
} from '@chth/ui/gym';
```

Styles are bundled in `@chth/ui/styles.css` and also exported standalone at `@chth/ui/gym.css`.

## Dev Catalog

Run `pnpm dev:tenant` and open `http://localhost:3001/dev/ui?tab=gym` to inspect every component interactively across `fa`/`en`, `light`/`dark`, and mobile/desktop viewports.

## Component Reference

### Shell & Navigation (`shell.tsx`)

| Component | Key Props | Purpose |
| :--- | :--- | :--- |
| `GymBrandMark` | `size?` | Dumbbell SVG brand mark. |
| `GymTopNavbar` | `brandName`, `logoUrl?`, `onBrandClick?`, `accountSlot?`, `actions?` | Sticky app navbar with account/sync slot. |
| `GymMobileBottomNav` | `items`, `activeId`, `onSelect`, `ariaLabel?`, `inline?`, `locale?` | Floating pill dock / bottom navigation with optional badge dots. |
| `GymPublicNav` | `brandName`, `links`, `onNavigate?`, `actions?` | Public top navigation with horizontally scrollable mobile links. |
| `GymPublicFooter` | `brandName`, `note?`, `links?`, `onNavigate?`, `locale?` | Public footer row. |
| `GymPublicSurface` | `theme?`, `children` | Surface wrapper applying `data-chth-product="gym"` and subtle highlight backdrop. |

### Feedback & Rest Timer (`feedback.tsx`)

| Component | Key Props | Purpose |
| :--- | :--- | :--- |
| `GymCardSkeletons` | `count?`, `height?`, `locale?` | Accessible loading skeleton stack (`role="status"` on first block only). |
| `GymDialog` | `open`, `onClose`, `title`, `size?`, `footer?`, `busy?` | Wrapper on `@chth/ui` `Dialog` (bottom sheet on mobile). |
| `GymConfirmDialog` | `open`, `title`, `message`, `danger?`, `promptValue?`, `onPromptChange?`, `onConfirm`, `onCancel` | Confirm / alert / prompt modal. |
| `GymToastStack` | `toasts`, `onDismiss`, `locale?` | `aria-live="polite"` toast stack with info/success/error accents. |
| `GymRestTimer` | `remainingSeconds`, `totalSeconds`, `onAddSeconds`, `onStop`, `locale?` | Rest timer pill with SVG progress ring and `+15s` / `+30s` buttons. |

### Check-in & Weekly Plan (`checkin.tsx`, `weeklyPlan.tsx`)

| Component | Key Props | Purpose |
| :--- | :--- | :--- |
| `GymCheckinModal` | `open`, `onClose`, `workoutTitle?`, `summaryText?`, `initialWeightKg?`, `lastWeightKg?`, `onSaveWeight?`, `onSkip?`, `onStartWorkout`, `locale?` | Two-step weigh-in sheet with `±0.1 kg` stepper. |
| `GymWeeklyPlanGrid` | `routines?`, `slots`, `todayIndex?`, `dayLabels?`, `onAssign?`, `onRemoveSlot?`, `onStartSlot?`, `emptyDayLabel?`, `locale?` | Saturday-first 7-day grid reusable for workout plans, class timetables, and shifts (drag-and-drop + tap-to-place). |

### Programs & Suggestions (`programs.tsx`)

| Component | Key Props | Purpose |
| :--- | :--- | :--- |
| `GymProgramCard` | `program`, `index?`, `onOpen?`, `locale?` | Program summary card with index, level, exercise count, and duration chips. |
| `GymPublicProgramsGrid` | `title?`, `description?`, `programs`, `onOpenProgram?`, `locale?` | Responsive program grid. |
| `GymProgramDetail` | `program`, `onStart?`, `onBack?`, `locale?` | Full program page with numbered exercises, sets/reps, rest, and lazy GIF media. |
| `GymProgramNotFound` | `onBrowse?`, `locale?` | 404 state for missing program URLs. |
| `GymSmartSuggestions` | `initialHeightCm?`, `initialWeightKg?`, `initialGoal?`, `suggestions`, `onApply?`, `onOpenProgram?`, `onOpenCatalog?`, `locale?` | Interactive BMI & fitness goal calibrator with rationale callout. |
| `GymPresetsExplorer` | `presets`, `onOpenPreset?`, `locale?` | Level-filterable preset catalog. |
| `GymProfileSuggestionsBanner` | `title`, `description`, `actionLabel?`, `onAction?`, `onDismiss?`, `locale?` | Dismissible tip banner. |

### Progress & Share Card (`progress.tsx`, `bodyPaths.ts`, `types.ts`)

| Export | Key Props / Signature | Purpose |
| :--- | :--- | :--- |
| `suggestNextSet` | `(lastSets, targetReps?) => GymProgressionSuggestion \| null` | Double-progression calculator (`+2.5 kg` at `>= 20 kg`, `+1 kg` below, `+1 rep` for bodyweight). |
| `formatProgressionSuggestion` | `(suggestion, locale?) => string` | Localized suggestion label with Persian digits in `fa`. |
| `GymProgressionHint` | `suggestion`, `locale?` | Chip rendering the next-set progression target. |
| `GymMuscleMap` | `muscles?`, `activeMuscles?`, `view?`, `onSelectMuscle?`, `showLegend?`, `locale?` | Interactive front/back SVG anatomy map (`BODY_PATHS`, MIT `melihcolpan/MuscleMap`). |
| `GymShareCard` | `metrics`, `brandName?`, `onShare?`, `onDownload?`, `locale?` | Workout / monthly recap card with Summary/Stats toggle, muscle map & volume switches, and copy text. |

### PWA, Sync & Activation (`pwa.tsx`)

| Component | Key Props | Purpose |
| :--- | :--- | :--- |
| `GymInstallBanner` | `appName`, `description?`, `iconUrl?`, `onInstall`, `onDismiss`, `inline?`, `locale?` | Safe-area dismissible install banner that clears bottom nav at `320×568`. |
| `GymInstallCard` | `appName`, `onInstall`, `locale?` | Persistent profile install card. |
| `GymSyncIndicator` | `state`, `pendingCount?`, `locale?` | Online / offline / syncing / error status pill. |
| `GymOfflineBanner` | `lastSyncedAt?`, `pendingCount?`, `onRetry?`, `locale?` | Offline queue status with Jalali date & 24-hour timestamp. |
| `GymNotifyCard` | `enabled`, `linked?`, `time24h?`, `onToggle`, `onTimeChange?`, `onLink?`, `locale?` | Opt-in Telegram reminder switch + 24-hour time picker. |
| `GymActivationCard` | `mode`, `lastWorkoutTitle?`, `recapText?`, `shareSlot?`, `onStartGuided?`, `onRepeatLast?`, `onOpenPlan?`, `onDismiss?`, `locale?` | First-workout setup, repeat-last-workout, and finished recap card. |
