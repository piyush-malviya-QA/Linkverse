# Project: Linkverse — Link Preview Pipeline

## Vision

Build a full link metadata pipeline for the Linkverse React Native / Expo app.
When a user pastes a URL, the app should resolve redirects, verify the link is alive,
extract rich metadata (title, image, platform), and save a structured link record to `links.json`.

## Core Requirements

- Resolve masked / shortened URLs to their final destination before any processing
- Block saving dead links (404, 410, 5xx); warn on auth-gated links (401, 403)
- Use oEmbed for platforms that support it — highest quality, no scraping
- Fall back to `link-preview-js` for OG/meta tag parsing on non-oEmbed sites
- Identify the platform (YouTube, GitHub, Reddit, …) and surface it in the UI
- Persist both `originalUrl` and resolved `url` in the `Link` interface

## Constraints

- React Native / Expo — must work on iOS and Android
- `link-preview-js` must be React Native compatible (MIT license, it is)
- Network requests must have timeouts and redirect limits (no infinite loops)
- Background status re-pings on home screen load must be non-blocking

## Stack

- React Native + Expo
- TypeScript
- NativeWind (Tailwind)
- `links.json` flat-file persistence
