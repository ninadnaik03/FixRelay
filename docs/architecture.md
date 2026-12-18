# Architecture

```mermaid
flowchart LR
  Browser[React workspace] -->|/api| Express[Express routes]
  Express --> Zod[Zod validation]
  Express --> Domain[Coverage, conflicts, recovery, handoff]
  Express --> Mongo[(MongoDB)]
  Express --> GitHub[GitHub public commit API]
  Tests[Vitest and Playwright] --> Express
  Tests --> Browser
  Tests --> TestMongo[(Isolated test database)]
```

The Express service connects to MongoDB before listening. Investigations contain stable-ID evidence, separate unverified hypotheses, deployment verification results and recovery assessments. Each evidence entry carries source, service, environment, observed time, provenance, type and payload. Domain modules derive coverage gaps and comparable-metric conflicts from stored evidence. The handoff Markdown cites evidence IDs and separates facts, hypotheses, conflicts and missing information.

The GitHub service calls a fixed `api.github.com` endpoint with validated owner, repository and full SHA; it has a five-second timeout and stores the result and checked time. A plausible SHA is never labelled verified without a matching GitHub response.

Rollback is a Git revert of this branch's new application files. The seed is idempotent and only changes records with the three exact synthetic titles.
