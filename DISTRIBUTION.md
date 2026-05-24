# AI Desk Bots Distribution Plan

## Channel Order

1. GitHub Releases for alpha and beta builds.
2. A simple official landing page that links to the latest GitHub release.
3. Microsoft Store/MSIX after stability, signing, and onboarding are ready.
4. Steam only if the app becomes game-like with skins, achievements, or collectible bot mechanics.

## Release Checklist

- Run `npm run check`.
- Run `npm run dist`.
- Current expected Windows artifacts:
  - `release/AI Desk Bots-0.1.2-Setup-x64.exe`
  - `release/AI Desk Bots-0.1.2-Portable-x64.exe`
- Test the generated installer and portable build on a clean Windows user profile.
- Confirm first launch shows only ChatGPT, Claude, and Gemini.
- Confirm `Mouse grab` can be turned off and clicks pass through.
- Confirm `Do not disturb` suppresses random chatter.
- Confirm game/fullscreen auto-hide works.
- Confirm custom bot image, bot name, and bot-specific lines persist after restart.
- Upload installer and portable build to GitHub Releases.
- Add a short note about Windows SmartScreen for unsigned early builds.

## SmartScreen Note

Early builds may show a Windows SmartScreen warning if the app is unsigned or has low reputation. For public releases, prefer Microsoft Store/MSIX or a consistent code-signing certificate.

## Suggested Release Assets

- `AI Desk Bots Setup.exe`
- `AI Desk Bots Portable.exe`
- 10-20 second demo GIF
- Screenshot of the control panel
- Screenshot of custom bot image flow
