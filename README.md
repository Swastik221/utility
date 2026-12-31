# Stoic

**The planner for people who refuse to be average.** You do not control the day, only what you do next. A daily planner for Mac and Windows with a companion that lives on your screen, keeps your place, and gets you to start.

[Download](https://swastik221.github.io/utility/) · [Releases](https://github.com/Swastik221/utility/releases)

![The Today page](site/public/shots/larpers-today.png)

## What it does

- **Today:** your timetable, tasks and one real, sourced quote a day.
- **Just 2 minutes:** the smallest possible start, for the thing you keep avoiding.
- **A companion that floats over your other apps:** ask it what is left, add things by typing, and get told to drink water.
- **Workout, journal, screenshots, notes, focus timer, clipboard history and calculator.**
- **Two worlds:** LARPERS, a dark room with one ember, and NERDS, a clear desk. The same features in both.
- **Your own hero:** any photo becomes a living pixel face, made on your computer.

## Privacy

Everything stays on your computer. There is no account, server or tracking. The journal and clipboard history are encrypted. The app goes online only for the calendar link you add and for an update check you start. See [SECURITY.md](SECURITY.md).

## Work on it

```bash
npm install
npm run dev
```

`npm run check` runs types, unit tests, a build and the app tests. App tests run in invisible windows with their own data, so they never touch yours.

| Folder | What is in it |
| --- | --- |
| `src/shared` | All rules: schedule, reminders, typed requests, workouts. Pure functions, fully tested |
| `src/main` | Windows, storage, encryption, screenshots, calendar |
| `src/renderer` | Pages, both themes, and the art, which is drawn entirely in code |
| `site` | The landing page, using the same art and rules |

To release, change `version` in `package.json` and push a tag such as `v1.0.1`. Mac and Windows installers are built, installed, tested and published automatically.

## Signing

Downloads are not yet signed with paid certificates, so both systems warn on first open. To sign the Mac build, add `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` as repository secrets and pass them to the package step. The build config switches signing on when it sees them.

Apache 2.0. Third-party licences are in [THIRD_PARTY.md](THIRD_PARTY.md).
