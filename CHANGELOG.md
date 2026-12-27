# Changelog

All notable changes to **BaconHouse** are documented here following `MAJOR.MINOR.PATCH` rules in [VERSIONING.md](./VERSIONING.md).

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
