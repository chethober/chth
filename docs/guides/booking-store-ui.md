# Booking & Store UI (`@chth/ui/booking`, `@chth/ui/store`)

Typed React components for **booking** (`modules/service`) and **store** (`modules/store`) surfaces, matching `@chth/ui/public` and `@chth/ui/gym`.

All components inherit `@chth/ui` storefront (`--sf-*`) and core (`--chth-*`) tokens, use **logical CSS properties only**, format money via `formatMoney(..., { currency: currency || 'IRT', locale })` (displaying `تومان`/`Toman` with Persian digits in `fa`, never raw `IRR`/`USD`), and use Saturday-first Jalali dates and 24-hour time from `@chth/ui/jalali`.

## Imports

```ts
import {
  BookingServiceList,
  BookingStaffPicker,
  BookingDateStrip,
  BookingCalendar,
  BookingTimeSlotGrid,
  BookingSummarySheet,
  BookingConfirmationCard,
  BookingManageCard,
  BookingAgendaTimeline,
} from '@chth/ui/booking';

import {
  StoreFilterBar,
  StoreProductCard,
  StoreProductDetailSheet,
  StoreCheckoutForm,
  StoreOrderTrackingTimeline,
  StoreFulfillmentCard,
} from '@chth/ui/store';
```

Styles are bundled via `@chth/ui/styles.css` (and exported standalone as `@chth/ui/booking-store.css`).

## Reuse of Existing Layers

- `BookingSummarySheet` wraps `CheckoutSheet` (`@chth/ui/public`).
- `BookingAgendaTimeline` delegates weekly timetable views to `GymWeeklyPlanGrid` (`@chth/ui/gym`).
- `StoreFilterBar` reuses `CategoryRail` (`@chth/ui/public`).
- `StoreProductDetailSheet` wraps `Dialog` (`@chth/ui`).
- `StoreOrderTrackingTimeline` wraps `OrderTrackingView` (`@chth/ui/public`).

## Dev Catalog

Preview interactively on the tenant-node Vite server:

- `/dev/ui?tab=booking`
- `/dev/ui?tab=store`
