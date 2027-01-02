# Changelog

All notable changes to **BaconHouse** are documented here following `MAJOR.MINOR.PATCH` rules in [VERSIONING.md](./VERSIONING.md).

## [0.3.0] - 2027-01-02

### Added
- **Unified Design System Tokens (`src/theme/tokens.ts`)**: Standardized 4pt spacing scale (`space`), 4 concentric radii (`radius`), modular 7-step type scale (`typeScale`), and touch-target constants (`touch`), plus proportional `lh()` line-height scaling in `ThemeProvider` so `+25%` text size never crushes line spacing.
- **Thumb-Zone Mobile Creation FABs & Tablet Grid (`744px+`)**: Moved primary mobile creation buttons (`+ Catet Resep`, `+ Catatan Baru`, `+ Upload Foto`) into the bottom-right Natural Thumb Zone (`bottom: 14px` above the dock, auto-hidden when the keyboard opens, with `192px` Bacon patrol clearance and `16pt` FAB font cap for 390pt iPhone 13 at `+25%` text), freeing full-width mobile search bars and adding 2-column iPad/tablet grids starting at `744px`.
- **Web Hover Micro-Layer, Keyboard `:focus-visible` & Skeleton Shimmers**: Added desktop pointer hover lift inside `PressScale` (without shifting hit bounds or breaking NativeWind v4 on iOS), high-contrast `:focus-visible` rings & themed text selection in `global.css`, asymmetric `quickExit` animations on `ConfirmModal`, and reduced-motion-aware `SkeletonCard` initial loaders.

### Fixed
- **P0 Cook Mode Dark Contrast (`2.39:1` → `10.92:1`)**: Fixed unreadable dark ingredient quantities (`ingRefQty`) in `src/app/recipe/[id].tsx` by switching from `c.headerBg` to `c.wordmarkAccent`.
- **P1 Dark Mode Primary CTA Contrast (`3.18:1` / `2.99:1` → `4.90:1` / `5.02:1`)**: Deepened dark-mode `primary` terracotta/amber across Pandan, Biru, and Jati themes to pass WCAG 2.1 AA with white text, and separated semantic `warning`, `borderControl`, `successAction`, and timer track tokens from `c.points`.
- **Touch Targets (`≥ 44pt`) & Destructive Safety Separation**: Upgraded Back, Gear, Call, Edit/Delete, Servings Stepper, Filter Chips, Timer Chips, and Step Reorder controls to meet iOS/Android `≥ 44pt` hit areas with a `12px` safety gap before Delete buttons.
- **Typography Weight Hierarchy & `tabular-nums`**: Activated `Nunito_400Regular` for body/metadata/timestamps to reduce ExtraBold weight inflation, added `tabular-nums` to Cook Mode countdown clocks and counters, re-enabled iOS edge-swipe back on `recipe/new`, toned down haptic overuse in `PressScale`, and honored OS Reduce Motion across Web `matchMedia`, Bacon patrol loops, and Boutique pose animations.
- **iPhone 13 & iOS 27 Liquid Glass Polish**: Moved `ToastBanner` to top safe-area (`top: Math.max(insets.top, 12) + 8`, slide-down animation) so it never collides with the 34pt Home Indicator, dock, FAB, Bacon, or iOS keyboard; hid mobile FABs while the keyboard is open; widened Bacon–FAB clearance to `192px`; added explicit `presentationStyle="fullScreen"` on Cook Mode and Gallery Lightbox modals; unified `note/[id].tsx` delete confirmation onto `ConfirmModal`; replaced raw square browser input outlines with rounded outer-shell `:focus-within` rings across all inputs; and aligned Desktop Chat Bacon perch height (`96px`) cleanly above the chat composer.

## [0.2.1] - 2026-12-29

> Run `supabase/migrations/0004_private_realtime_channel.sql` in the Supabase SQL Editor **before** releasing this version.

### Security
- **Private Family Channel**: Live chat, online status, and call signaling now use a private Realtime channel that only signed-in household members can join (`0004_private_realtime_channel.sql`).

### Fixed
- **Lists No Longer Go Empty on a Bad Connection**: Recipes, notes, chat, and gallery stay on screen when a refresh fails, with a single notice per outage.
- **Failed Saves Are No Longer Reported as Saved**: Recipes, notes, gallery photos, and profile photos only appear, award Coins, and show a success message after the server confirms them. A failed recipe or note keeps the editor open with its content.
- **Declining a Call No Longer Hangs Up on Everyone**: One person declining or leaving only affects that person, the caller is told who could not answer, and people already in a call decline new ones automatically.
- **Cook Mode Timers Keep Running Between Steps**: Each step has its own timer, timers from other steps stay visible and are one tap away, and time stays accurate after the app has been in the background.
- **Screen Stays On in Cook Mode** on supported devices and browsers.

## [0.2.0] - 2026-12-28

### Added
- **Quote-to-Reply & WhatsApp-Style Chat Bubbles**: Swipe-right gesture (plus one-click desktop reply button) to quote and reply to any message, reply preview bar above the composer, compact inset quote card with straight accent bar, per-member colored sender names & inline timestamps inside incoming bubbles (matching consistently across both sender labels and quotes), tap-to-scroll to the original message, and dedicated `messages.reply_to` JSONB column (`0003_chat_reply_to.sql`).
- **Intuitive Recipe Step Reordering & Universal Delete Confirmation Modals**: Redesigned each recipe step card with a dedicated header bar (`Langkah N`), 1-tap `↑`/`↓` animated swap arrows, an unmistakable `≡ Geser` / `≡ Drag` handle powered by native Gesture Handler coordination (preventing scroll/sheet pull-down on mobile), auto-growing ingredient/step textareas, a single-line timer bar with underlined custom input + `5`/`10` presets + clear **Remove / Hapus** pill, full time unit labels (`menit`/`detik`/`minutes`/`seconds`), concise gallery search placeholder (`Cari foto...` / `Search photos...`), and reusable `ConfirmModal` guards across all delete buttons (cover photo, steps, timers, recipes, notes, gallery photos).
- **Modern Theme-Aware Web Scrollbars**: Replaced harsh default browser scrollbars with subtle, dark/light-aware thin rounded scrollbars across the Web PWA.
- **Responsive Desktop Web Layout, Roaming Bacon & Center Spotlight Bacon Shop Menu Bar**: Modern 2-column desktop app shell (`>= 960px`) with a dedicated left navigation rail, highlighted **Toko Bacon / Bacon Shop** entry (with live equipped Bacon sprite + Coin balance), symmetrical `2 · 1 · 2` mobile bottom dock placing Bacon Shop in the center gold medallion, live roaming `BaconPetOverlay` on both mobile and desktop web, multi-column visual recipe & note grids, expanded Bento gallery, and framed desktop chat canvas.

### Fixed
- **Settings iOS Row Alignment Bug**: Replaced NativeWind v4-incompatible `Pressable` function styles with `<PressScale>` / static styles so `Bahasa`, `Tema`, and `Tampilan` rows render horizontally aligned on iOS.
- **Photo Upload Reliability (Web & Native)**: Fixed `"Gagal membaca file foto."` error by decoding `data:` URIs directly into `Uint8Array` (bypassing CSP `fetch` blocks), reading native files via `expo-file-system` binary bytes, and allowing `data: blob:` in `vercel.json` `connect-src`.
- **Toast Readability & Semantic Tones**: Fixed invisible white-on-light text in Dark Mode on `ToastBanner` and added distinct high-contrast error vs. success styles in both Light and Dark modes.
- **Deleted Recipe Chat Embeds & Zero-Flicker Sync**: Chat cards referencing a deleted recipe now cleanly render a non-clickable `"Resep sudah dihapus"` / `"Recipe was deleted"` state without flickering back to artwork during background syncs, plus two-way Phone ↔ Web Realtime chat auth sync (`supabase.realtime.setAuth`).
- **WebRTC Signaling Glare Fix**: Serialized per-peer SDP/ICE signaling with WebRTC Perfect Negotiation in `src/platform/webrtc.web.ts` to eliminate `Failed to set local answer sdp: Called in wrong state: stable` errors when multiple accounts sign in concurrently.

## [0.1.0] - 2026-12-28

### Added
- Initial release of **BaconHouse**, a private 4-member family hub for Android, iOS (Expo), and Web PWA backed by Supabase and WebRTC.
- **Recipes**: catalog with fridge ingredient presets, custom ingredient search, smart portion scaling (1–12 servings), cartoon dish artwork fallbacks, and full-screen Cook Mode with step animations, countdown timers, and chime/haptic alerts.
- **Family Notes**: tagless rich-format note editor (headings, bullets, bold, italic, highlight) with pinning and one-tap shopping list import.
- **Family Chat & Calls**: persisted chat history, Realtime presence, rich recipe card embeds, virtualized `FlatList` with smart auto-scroll, and WebRTC voice/video calls.
- **Shared Bento Gallery**: asymmetric bento photo grid with description search, likes, comments, and photo deletion.
- **Bacon Mascot & Boutique**: interactive 8-bit pixel-art dog mascot with 60fps `Animated.Value` movement, layered 64x64 wardrobe (15 hats, outfits, and shoes), and pixelated Coin economy.
- **Themes, Dark Mode & Accessibility**: 3 solid themes (Pandan, Ceramic Blue, Warm Teak) with System/Light/Dark modes, Night Login backdrop, `+0%` to `+25%` text size slider, English/Indonesian i18n, and Settings version display (`v0.1.0`).
- **Security & Persistence**: Supabase SQL migrations (`0001` & `0002`) with household RLS, private signed-URL storage (5 MB image guard + storage cleanup), server-side Coin & boutique RPCs, strict Vercel CSP, and persistent native storage via `expo-file-system`.
