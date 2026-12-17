---
name: pickleball-frontend-design
description: >-
  Mandatory frontend inspection and UI consistency guide for the Pickleball Queue app.
  ALWAYS activate and read this skill before adding or modifying any UI, page, modal,
  court card, mobile navigation, or feature in this repository.
---

# Pickleball Queue Frontend Design & Consistency Skill

Whenever adding a new feature or modifying existing UI in this repository, **always read the existing frontend implementation first** before designing or writing new components.

## 1. Required Files to Read Before Editing UI

Before implementing any UI change, inspect:
1. `app/globals.css` — Custom theme tokens (`bg-court-green`, `text-ball-yellow`, `card-shadow`, etc.) and typography.
2. `app/page.tsx` — Primary layout, hero header, view switcher, mobile bottom navigation bar, and the signature **Queue Mode Court Card** UI.
3. `components/OrgHubPanel.tsx` & `components/RoundRobinPanel.tsx` — Card layouts, modals, tables, and phase controls.

## 2. Signature Design Tokens & Visual Language

- **Primary Court Green**: `#3e6b39` (`bg-court-green` / `bg-[#3e6b39]`), dark border `#254621` / `#2f552b`.
- **Ball Yellow / Lime Accent**: `#e2f13c` (`bg-ball-yellow` / `text-ball-yellow`), hover `#d6e534`.
- **Soft Surface Green**: `#f0f4f0` for tinted callouts, strips, and secondary buttons.
- **Cards**: `bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow`.
- **Modals**: `fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs`, `rounded-3xl`, `#3e6b39` header bar with `#e2f13c` icon accent.
- **Animations**: Use `motion/react` (`motion`, `AnimatePresence`) for smooth transitions, progress timelines, and modal/tab reveals.

## 3. Court & Matchup Card Pattern (Always Reuse!)

Any feature that displays pickleball court matchups (Queue Mode, Round Robin, etc.) MUST reuse the signature horizontal court card layout from `app/page.tsx`:
- Container: `relative border-4 rounded-2xl p-3 sm:p-4 text-white shadow-inner overflow-hidden flex flex-col justify-between min-h-[200px] sm:aspect-[1.3] select-none card-shadow transition-all duration-300`
  - Undecided state: `bg-court-green border-[#254621]`
  - Decided state: `bg-slate-700 border-slate-800`
- Court overlays (`pointer-events-none`):
  - Outer court border (`border-2 border-white/25 rounded-lg m-1`)
  - Left & right kitchen lines (`left-[32%]`, `right-[32%]`, `w-0.5 bg-white/25`)
  - Center service lines (`top-[50%]`)
  - Center vertical Net line (`left-1/2 w-1.5 bg-ball-yellow -translate-x-1/2`, dims to `opacity-30` when decided) + `Net` badge at top
- Header strip: `bg-black/20 rounded-lg px-2.5 py-1 mb-2` showing `Court {id}` in `text-ball-yellow` and `{Team A / Team B} won!` badge.
- Horizontal 2-column team grid (`grid-cols-2 gap-x-4 sm:gap-x-12`):
  - Losing side dims (`opacity-35 grayscale-[50%]`) once a winner is set.
  - Top button on each side (`Team A` / `Team B`) marks that team as winner (`bg-[#e2f13c] text-[#3e6b39]` when winner).
  - Player slots: `bg-black/35 hover:bg-black/45 border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold` (`bg-amber-400 text-slate-950` when selected for tap-to-swap).

## 4. Mobile-First & Navigation Rules

- Never rely on non-existent Tailwind breakpoints like `xs:` (Tailwind v4 defaults are `sm:`, `md:`, `lg:`, `xl:`).
- Ensure key actions (like Organization sign-in or phase progress) have clear labels on mobile instead of unlabeled icon-only buttons or truncated pills (`2. Rou...`).
- When placing fixed bottom bars/timelines on mobile (`fixed bottom-0 inset-x-0 z-40`), add sufficient bottom padding (`pb-24` / `pb-28`) to the main container so content is never covered.
