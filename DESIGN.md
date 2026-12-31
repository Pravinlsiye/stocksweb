# Design

## Register

Product

## Direction

Contract note: a compact full-width sheet for daily NSE analysis. Put the decision, reference price, freshness and risk before the supporting evidence. Keep automatic, light and dark theme choices in Settings.

## Typography

Use the locally bundled Geist Variable with regular and semibold text. Data uses tabular numerals at 12px or larger. Keep monospace only for keyboard keys or code.

## Color and surfaces

Use cool neutral OKLCH surfaces, hairline dividers and an ink rule above the decision. Prices stay neutral except for direction, P&L, attention and risk. Price ladders use the report's reference entry or trigger, red SL and green target segments at their actual prices, and separate printed labels. The last-price marker sits below the line so equal prices stay legible.

## Icons and imagery

Use the real report data and charts as the visual content. Keep controls text-labeled; add no icon or photo dependency.

## Layout

- A compact header contains five modes, connection status, Activity and Settings. The command row contains the symbol or universe, primary action, recent symbols, last saved bar, sync and Watchlist.
- Watchlist is a searchable sheet, not a persistent rail. Settings and Activity are labelled dialogs.
- From 1180px, Intraday and Monitor place news and collapsed-by-default Gemini review in a 312px side column. Narrower windows stack these under the report.
- At 640px or less, price levels become rows. Wide tables scroll locally with the identifying column pinned.
- Movers puts the active filter summary and categories above top calls and sortable results. Monitor puts the position decision, feed status, stop, targets and tracking controls before the chart.

## Components and interaction

- Use manual tab activation: arrows, Home and End move focus. Enter and Space activate. Support the skip link, `/` shortcut and native dialog focus return.
- Keep symbol selection, sync, settings, and job queue actions visible and named.
- Use sentence-case headings and labels. Keep field errors next to the relevant action.
- Keep drafts, focus and results stable during refresh. A stale snapshot shows its last successful time and a retry action; a failed first load does not look idle.
- No poll animation or animated skeletons. Sheets fade in over 160ms with at most 8px movement.
- Respect reduced motion, visible focus, and comfortable touch targets.
