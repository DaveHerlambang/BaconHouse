# Changelog

All notable changes to **BaconHouse** are documented here following `MAJOR.MINOR.PATCH` rules in [VERSIONING.md](./VERSIONING.md).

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
