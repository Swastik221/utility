# Stoic

**The planner for people who refuse to be average.** You do not control the day, only what you do next.

Built by Swastik, with coffee. Private source, all rights reserved. See [LICENSE](LICENSE).

## Work on it

```bash
npm install
npm run dev
```

`npm run check` runs types, unit tests, a build and the app tests. App tests run in invisible windows with their own data.

| Folder | What is in it |
| --- | --- |
| `src/shared` | All rules: schedule, reminders, typed requests, workouts. Pure functions, fully tested |
| `src/main` | Windows, storage, encryption, screenshots, calendar |
| `src/renderer` | Pages, both worlds, and the art, which is drawn entirely in code |
| `src/android`, `android` | The Android app: the same pages and rules, plus the floating mascot, reminders and storage in Java |
| `site` | The landing page, using the same art and rules |

## Release

1. Change `version` in `package.json`, commit, and push.
2. Run the "Build and test" workflow on GitHub. It builds, installs and tests the app on real Mac and Windows machines.
3. Run `npm run release`. It takes the installers from that run and publishes them to the public `stoic-releases` page, which the landing page and the app's update check use.
4. To update the landing page, run `npm run site`, then `npx vercel link site-dist --project stoic-planner` and `npx vercel deploy site-dist --prod`. The page lives at https://stoic-planner.vercel.app.

While this repository is private, build minutes are limited, and Mac minutes cost ten times as much. That is why the workflow only starts when asked.

## Android

`npm run android` builds the pages into the Android project, and `npm run android:pages` tests them at phone and tablet size. The "Android" workflow builds the app and uses it on three emulators. Then `npm run android:release <run id>` signs it with the key in `~/stoic-signing` and adds it to this version's release. Keep a private copy of that folder: without it, people who have the app cannot update.

## Signing

Installers are not signed with paid certificates yet, so both systems warn on first open. For the Mac build, add `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` as repository secrets. Signing then switches itself on.
