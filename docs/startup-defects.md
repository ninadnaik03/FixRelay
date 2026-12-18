# Manual acceptance defects: FR-001 and FR-002

## FR-001 — `MONGODB_URI` missing on backend startup

**Observed:** `npm.cmd run dev` failed until `MONGODB_URI` was set manually. The documented `.env` was at the repository root, but npm runs the server workspace script with `server/` as its working directory. `dotenv/config` therefore searched `server/.env` and did not load the root file.

**Fix:** `server/src/index.js` now passes the root `.env` URL to `dotenv.config()` explicitly. Existing shell environment variables still take precedence, as dotenv's default behavior does not override them.

**Verification:** A new startup test spawns `node src/index.js` from `server/` with `MONGODB_URI` removed from its environment. It connects to the local MongoDB server using the root `.env` and reports `FixRelay API listening`; `npm.cmd test` passed 8 tests. The test skips in CI when the ignored local `.env` is absent; CI supplies `MONGODB_URI` explicitly.

## FR-002 — blank development page and Rolldown refresh error

**Observed:** The client ran Vite 7.3.8 while npm hoisted Vite 8.4.4 for Vitest and plugin peers. `@vitejs/plugin-react@5.2.0` resolved Vite 8's Rolldown-native `vite/internal` refresh wrapper, but the dev server supplied Vite 7's transform context. The resulting `Missing field moduleType` error is dev-only, so the previous production build could succeed while the page stayed blank. [The related upstream analysis](https://github.com/withastro/astro/issues/16229) describes the same mixed-major mechanism.

**Fix:** The client now declares Vite `^8.4.4`, matching the version already required and hoisted by the installed plugin stack. The lockfile removes the nested Vite 7 copy. React, Tailwind and Vitest versions were left as they were; no broad dependency upgrade was made.

**Verification:** `npm.cmd ci` succeeded with 351 packages. After installation, `npm.cmd ls vite @vitejs/plugin-react rolldown @tailwindcss/vite --all` showed a single deduplicated Vite 8.4.4 for the client, React plugin, Tailwind plugin and Vitest. The Playwright regression now starts the actual `client/vite.config.js` in development mode, renders the workspace, exercises create/refresh/evidence/prompt/recovery flows, and asserts no `moduleType`, refresh-wrapper, transform or Rolldown browser-console errors. `npm.cmd run test:browser` passed 1 test. `npm.cmd run build` passed under Vite 8.4.4 (15 modules, 258 ms, 229.73 kB JavaScript; 71.28 kB gzip).

The restricted browser run still logged unrelated blocked network requests for remote fonts and a 404 resource request. They did not prevent rendering and are not Vite transformation errors.
