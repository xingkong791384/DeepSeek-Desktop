# Security

## Reporting a vulnerability

Please do not publish account tokens, API keys, or exploitable details in a public issue. Use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability). Include the affected version and the steps to reproduce.

## Credential handling in this app

- API keys are entered by the user and stored by the upstream chat-demo frontend in its local web storage.
- Account sign-in uses a PKCE (S256) OAuth flow with the system browser and a loopback callback on `127.0.0.1`. No client secret or account password is stored in the app.
- The account token is written by the Electron main process under `%APPDATA%\DeepSeek Desktop`. On Windows it is encrypted with Electron `safeStorage` (DPAPI); the file is created with a user-only mode. Signing out deletes it.
- The renderer only receives the token through the preload bridge in order to attach it to requests to DeepSeek endpoints. The app has no backend server and no telemetry.
- External links are opened in the system browser. The Electron window runs with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.

Release archives are unsigned; Windows SmartScreen may show a warning for the downloaded `.exe`. Verify the SHA-256 value from the corresponding GitHub Release before running it.
