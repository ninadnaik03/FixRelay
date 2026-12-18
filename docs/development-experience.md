# Development experience and evaluation

The workspace began as an initialized Git checkout with no application code. A JavaScript monorepo kept the Express API, pure domain rules, React client, tests and docs together. The local PowerShell policy required `npm.cmd`. The user installed MongoDB Community Server and verified connectivity in Compass; the agent then verified real persistence with Vitest/Supertest against `fixrelay_test`.

The agent's sandbox could run Vitest, lint and Playwright but its Vite production build reported a directory access error. The user ran the production build independently against the current frontend and reported success. Browser testing initially lacked Playwright's bundled Chromium, so the test used installed Chrome on Windows. The browser test exposed an asynchronous form-reset bug, which was fixed, and a test race, which was addressed by waiting for persisted observations.

The automated evaluation covers create/edit/filter/reload through the API, stable IDs and handoff export, deterministic conflicts and recovery states, idempotent synthetic scenarios, and a browser journey through create, refresh, conflict, prompt copy and recovery. The three scenarios illustrate a pass, a conflict with failure, and inconclusive recovery. A real public GitHub commit check remains subject to network availability and rate limits.

For independent acceptance, create and edit an investigation, refresh and verify persistence, copy the CodeZero prompt, then classify a recovery measurement. Record that human verification separately from automated test results.
