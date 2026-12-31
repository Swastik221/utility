# Security and privacy

Report a problem privately through [GitHub security advisories](https://github.com/Swastik221/utility/security/advisories/new).

## What protects you

- **Windows are sandboxed.** They have no access to Node, files or the network, and a strict content policy blocks injected scripts.
- **Every request is checked.** Windows can only send a fixed list of actions, each validated, and each window is allowed only what it needs.
- **The journal and clipboard history are encrypted** with AES-256-GCM. The key is protected by Keychain on Mac and DPAPI on Windows. The journal is sent only to the main window, and never while it is locked.
- **The passcode** is stored as a salted scrypt hash, and repeated guesses are slowed down.
- **Calendars are untrusted.** Only public https addresses are fetched, with size and time limits, and they are read in a separate process.
- **Clipboard history is off by default.** It skips anything a password manager marks, and text that looks like a password, key or card number.
- **The packaged app is locked down.** It cannot be run as plain Node, and it checks that its own code has not been changed.

## What it does not protect against

- Someone who can already log in to your computer account can read your plan, tasks, notes and screenshots, which are not encrypted. The passcode hides the journal inside the app. It does not add a second layer of encryption.
- Backups and exports you save are not encrypted. The app says so when you make one.
- The current downloads are not signed by a registered developer, so check them against the published checksums.
