---
name: Mandli System
colors:
  surface: '#f2fcf2'
  surface-dim: '#d3ddd3'
  surface-bright: '#f2fcf2'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#ecf6ed'
  surface-container: '#e6f1e7'
  surface-container-high: '#e1ebe1'
  surface-container-highest: '#dbe5dc'
  on-surface: '#151e18'
  on-surface-variant: '#404944'
  inverse-surface: '#29332c'
  inverse-on-surface: '#e9f3ea'
  outline: '#707973'
  outline-variant: '#c0c9c2'
  surface-tint: '#326852'
  primary: '#04432f'
  on-primary: '#ffffff'
  primary-container: '#245b45'
  on-primary-container: '#98d1b5'
  inverse-primary: '#9ad3b7'
  secondary: '#236b49'
  on-secondary: '#ffffff'
  secondary-container: '#a7efc5'
  on-secondary-container: '#286f4d'
  tertiary: '#63290d'
  on-tertiary: '#ffffff'
  tertiary-container: '#803f21'
  on-tertiary-container: '#ffb292'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#b5efd2'
  primary-fixed-dim: '#9ad3b7'
  on-primary-fixed: '#002115'
  on-primary-fixed-variant: '#17503b'
  secondary-fixed: '#aaf2c7'
  secondary-fixed-dim: '#8ed6ac'
  on-secondary-fixed: '#002112'
  on-secondary-fixed-variant: '#005233'
  tertiary-fixed: '#ffdbcd'
  tertiary-fixed-dim: '#ffb597'
  on-tertiary-fixed: '#360f00'
  on-tertiary-fixed-variant: '#733518'
  background: '#f2fcf2'
  on-background: '#151e18'
  surface-variant: '#dbe5dc'
typography:
  headline-xl:
    fontFamily: Manrope
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Manrope
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Manrope
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-lg-mobile:
    fontFamily: Manrope
    fontSize: 20px
    fontWeight: '700'
    lineHeight: 28px
  headline-md:
    fontFamily: Manrope
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  headline-sm:
    fontFamily: Manrope
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  amount-display:
    fontFamily: Manrope
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: -0.02em
  amount-display-mobile:
    fontFamily: Manrope
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 30px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Noto Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Noto Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Noto Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Noto Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Noto Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
  label-sm:
    fontFamily: Noto Sans
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-mobile: 0.75rem
  margin: 1.5rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style

This design system is crafted for grassroots Indian enterprise: neighborhood kirana owners, tailors, workshop runners, and daily trade merchants. The interface bridges tactile intuition with modern ledger precision. It is human, sturdy, and dignified—avoiding alienating fintech abstraction or clinical Silicon Valley tropes.

The aesthetic philosophy centers on **warm, grounded utility**:
- **Honest & Direct:** High legibility, generous touch surfaces, and low cognitive overhead for busy shop environments lit by single tube lights or bright afternoon sun.
- **Voice-First Atmosphere:** Audio-driven entries and ambient listening states feel dependable, tranquil, and clear, providing prompt visual reinforcement for regional vernacular input.
- **Dignified Ledger Metaphor:** Borrowing the timeless reliability of cloth-bound physical bahi-khatas through warm paper-tinted backgrounds, balanced forest greens, and purposeful terracotta accents for credit tracking, without resorting to kitsch skeuomorphism.

## Colors

The palette balances earthy confidence, operational calm, and rigorous financial clarity under varied lighting conditions.

### Brand & Interactive Core
- **Primary Brand (`#245B45`)**: Authoritative, calming deep forest green. Anchors top-level headers, primary identities, and high-level summaries.
- **Primary Interaction / Active (`#347A57`)**: Natural green tuned for primary CTAs, active toggle states, confirmed voice capture cues, and interactive highlights.
- **Secondary Brand / Soft Accent (`#E8F0E8`)**: Muted sage surface for pill badges, selected states, and voice transcript bubbles.

### Canvas & Surface Structure
- **Main Background (`#F8F8F4`)**: Warm off-white canvas resembling natural ledger parchment; reduces eye fatigue compared to harsh stark whites.
- **Primary Surface (`#FFFFFF`)**: Pure crisp white reserved for focal cards, ledger line items, and active input containers.
- **Secondary Surface (`#F1F2ED`)**: Soft warm grey for table header strips, auxiliary metric tiles, and disabled zones.
- **Border / Divider (`#E3E8E1`)**: Soft grey-green providing structural demarcation without visual noise.

### Typography Hierarchy
- **Primary Text (`#202923`)**: Deep charcoal with green undertones; satisfies strict WCAG 2.2 AA contrast requirements against `#F8F8F4` and `#FFFFFF`.
- **Secondary Text (`#69736C`)**: Muted grey for sub-labels, timestamps, phone numbers, and supplementary voice confirmations.

### Ledger & Domain Semantics
- **Udhaar / Credit Given (`#BD704E`)**: Muted terracotta used exclusively for outstanding dues, credit lines, and customer balance reminders.
- **Semantic Success / Payment Received (`#278453`)**: Unambiguous green for settlement, stock replenishment, and recorded inflow.
- **Semantic Warning / Low Stock (`#D99A35`)**: Amber alert state, paired with `#F3E8CF` container tints.
- **Semantic Error (`#C94B45`)**: Crimson for failed sync, overdue debts, or cancelled transactions.
- **Semantic Info (`#527A9A`)**: Steel blue for system notices, multi-device backup alerts, and GST advisories.

### Voice Ambient Mode
- **Listening Sheet / Overlay (`#173C30`)**: Deep immersive forest green with pure `#FFFFFF` primary text and `#E8F0E8` live waveform hints during continuous voice recognition.

## Typography

Typography addresses two critical conditions: multi-script Indian language legibility (Devanagari, Tamil, Telugu, Gujarati, Bengali, etc.) and instant scanning of financial digits.

- **Primary Heading Family:** **Manrope**. Modern, geometric-humanist blend. Anchors primary ledger balances, customer names, and quick-action summaries.
- **Multilingual UI & Body Family:** **Noto Sans**. Built for universal clarity across Indic scripts, ensuring consistent baseline alignment and vowel sign rendering without clipping.
- **Numerals & Tabular Data:** All monetary amounts, transaction rows, and inventory quantities must enforce OpenType tabular figures (`font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1;`). Currency symbols (₹) render at equivalent cap-height to avoid optical baseline jumps.

## Layout & Spacing

A compact, thumb-driven layout system optimized for single-handed shopkeeper workflows and counter operations.

- **Grid Architecture:** 4 columns on mobile viewports (< 600px), 8 columns on tablet/point-of-sale displays (600px – 1024px), and 12 columns on desktop web back-office (> 1024px).
- **Edge Restraint:** Mobile margins are fixed to `margin-mobile` (`1rem / 16px`) to maximize horizontal line capacity for bilingual ledger rows and contact names.
- **Touch Ergonomics:** Interactive targets (mic trigger, quick balance inputs, payment confirmation) require a minimum target box of 48×48px with `space-sm` (`8px`) separation.
- **Bottom Utility Anchor:** Persistent bottom command sheet housing the primary omni-present microphone trigger, quick debit/credit keys, and vernacular switchers, clear of thumb reach interference.

## Elevation & Depth

This system avoids floating neo-morphic layers and murky multi-stop drop shadows. Counter counters and ambient shop lighting require clean visual structural boundaries.

- **Surface Stratification:** Layering relies primarily on tonal separation: the warm base (`#F8F8F4`) backs crisp white card containers (`#FFFFFF`), separated by delicate 1px perimeter outlines (`#E3E8E1`).
- **Low-Contrast Outlines:** Default cards, input blocks, and table cells use 1px solid `#E3E8E1` without shadow. Hover or active selection transitions border color to `#347A57` without layout shift.
- **Micro Ambient Elevation (Dropdowns & Floating FAB):** Voice record buttons and flyout menus utilize a localized, warm-tinted ambient shadow: `box-shadow: 0 4px 14px rgba(36, 91, 69, 0.12), 0 1px 3px rgba(32, 41, 35, 0.06);`.
- **Active Voice State Modal Sheet:** Slides up over an organic `#202923` scrim at 55% opacity, establishing high focus and isolation for audio speech processing.

## Shapes

The shape hierarchy balances clean modern software architecture with friendly approachable ergonomics:

- **6px (`rounded-sm`):** Badges, compact status chips, table tag markers, and secondary action toggles.
- **8px (`rounded-md`):** Form input fields, currency entry boxes, and primary standard buttons.
- **10px (`rounded-lg`):** Customer summary cards, ledger entry rows, daily turnover summary panels, and inventory items.
- **14px (`rounded-xl`):** Voice transaction bottom sheets, settlement dialogs, and barcode scan viewports.
- **Full Pill (`rounded-full`):** Omnipresent Voice Mic activator button and audio recording indicators.

## Components

### Buttons
- **Primary Interaction Button:** Background `#347A57`, text `#FFFFFF`, border-radius 8px. Height 48px on mobile for thumb accessibility. Active state darkens to `#245B45`.
- **Secondary / Ghost Button:** Background transparent or `#FFFFFF`, border 1px solid `#E3E8E1`, text `#202923`. Pressed state shifts background to `#F1F2ED`.
- **Udhaar (Give Credit) Action Button:** Background `#BD704E`, text `#FFFFFF`, radius 8px. Focuses intent immediately on balance liability.
- **Voice Mic Trigger (Omni-FAB):** 56px circular button floating or docked centered in the bottom bar. Background `#245B45`, icon `#FFFFFF`. When listening, scales gently with a pulsing ring of `#E8F0E8`.

### Ledger Line Items & Cards
- **Transaction Card:** Background `#FFFFFF`, 1px border `#E3E8E1`, radius 10px, padding `space-lg`. Left side contains customer avatar with regional initials, phone number, and timestamp. Right side features large tabular numeral amount (`#278453` with downward green arrow for incoming payments; `#BD704E` with upward terracotta arrow for Udhaar).
- **Balance Highlight Card:** Displayed atop customer profile. Split columns for total given vs total received. Bordered with `#E3E8E1`, surface `#FFFFFF`.

### Chips & Filter Badges
- **Status Filter Chips:** Height 32px, radius 6px. Default: surface `#FFFFFF`, border `#E3E8E1`, text `#69736C`. Selected: surface `#E8F0E8`, border `#347A57`, text `#245B45`, font weight 600.
- **Language Switcher Chip:** Quick pill displaying current input script (e.g., "हिंदी", "தமிழ்", "English") with an outline border `#E3E8E1` and subtle globe icon.

### Input Fields & Keypad
- **Text & Voice Inputs:** Height 48px, background `#FFFFFF`, border 1px solid `#E3E8E1`, text `#202923`, radius 8px. Right accessory houses a secondary mic icon in `#347A57` for field-specific voice dictation.
- **Large Amount Entry Display:** Height 64px, centered text, tabular numerals, 24px/32px font size. Subtle currency glyph prefix `₹` in `#69736C`. Focused outline turns to 2px solid `#347A57`.

### Checkboxes, Radios, & Switches
- **Form Controls:** Checkboxes and radio targets minimum 24×24px with 48px interactive touch area. Checked background `#347A57` with white checkmark. Inactive border 1.5px solid `#E3E8E1`.

### Voice-First Ambient Sheet
- **Active Listening Container:** Docked bottom overlay sheet with background `#173C30`, radius 14px top corners. Contains dynamic audio soundwave animation in `#E8F0E8`, real-time speech-to-text live parsing in `#FFFFFF` (`body-lg`), and an immediate one-tap confirm or retry pill.