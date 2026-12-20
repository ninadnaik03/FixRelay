# Architecture

```mermaid
flowchart LR
  Browser[React workspace] -->|/api| Express[Express routes]
  Express --> Zod[Zod validation]
  Express --> Domain[Correlation, graph, ranking, recovery, handoff]
  Express --> Mongo[(MongoDB)]
  Express -->|optional commit check| GitHub[GitHub public commit API]
  Fixtures[Local demonstration fixtures] --> Public[Public pages and browser demo]
  Synthetic[Synthetic inputs and separate labels] --> Evaluator[Offline evaluation]
  Evaluator --> Projection[Validated compact projection]
  Projection --> Public
  Tests[Vitest and Playwright] --> Express
  Tests --> Browser
  Tests --> TestMongo[(Isolated test database)]
```

The Express service connects to MongoDB before listening. Investigations contain stable-ID evidence, separate unverified hypotheses, deployment verification results and recovery assessments. Each evidence entry carries source, service, environment, observed time, provenance, type and payload. Domain modules derive coverage gaps and comparable-metric conflicts from stored evidence. The handoff Markdown cites evidence IDs and separates facts, hypotheses, conflicts and missing information.

The GitHub service calls the fixed `api.github.com` endpoint with validated owner, repository and full SHA. It has a five-second timeout and stores bounded commit files, available patch excerpts, verification status and checked time. A plausible SHA is never labelled verified without a matching GitHub response. Correlation, graph and ranking are derived on read from the persisted investigation document. Older documents need no migration and may produce limitations or abstention where structured data is absent. Legacy threshold results remain readable. Verified recovery requires statistical assessment of cited baseline, degraded and post-fix observations.

Appends use atomic updates. Evidence, hypotheses, deployment checks and recovery assessments accept a caller-supplied idempotency key scoped to one investigation and append type. The public demo runs locally and makes no operational requests. Benchmark labels are joined after prediction by the offline evaluator. The frontend receives the validated compact measurement projection. See the [v4 report](incident-intelligence-v4/report.md) for the benchmark design and [API contract](api.md) for supported request behaviour.

The seed is idempotent and only changes records with the three exact synthetic titles.

The Vercel Node.js Function reuses the Express routes and initializes its database connection on demand. Its public boundary establishes a separate anonymous visitor session and scopes reads and atomic writes to the owning session. Local startup and historical records retain their trusted-development workflow. The [production deployment guide](production-deployment.md) describes the separate routing, database network prerequisites and retention policy.
