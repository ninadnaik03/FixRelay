export const groups = [
  ['deployment', 2, 'deploy', [
    ['checkout', 'retry fanout', 'inventory', 'retry budget exhausted'],
    ['catalog', 'serializer incompatibility', 'search', 'unexpected response field'],
    ['billing', 'rounding regression', 'ledger', 'minor units diverge'],
    ['uploads', 'chunk parser regression', 'object-store', 'final chunk rejected'],
    ['notifications', 'worker concurrency regression', 'mail-router', 'duplicate dispatch attempts'],
    ['sessions', 'codec version mismatch', 'session-store', 'unknown codec version'],
    ['recommendations', 'cache key regression', 'feature-store', 'tenant key miss'],
    ['reports', 'pagination loop', 'analytics-store', 'cursor repeats on next page']
  ]],
  ['configuration', 2, 'config', [
    ['auth', 'issuer mismatch', 'identity', 'token issuer rejected'],
    ['checkout', 'timeout budget override', 'inventory', 'deadline shorter than dependency round trip'],
    ['invoices', 'feature flag scope error', 'tax-adapter', 'flag enabled in the wrong tenant'],
    ['delivery', 'route configuration error', 'geo-router', 'no route for regional zone'],
    ['media', 'storage endpoint override', 'blob-store', 'requests sent to standby endpoint'],
    ['exports', 'queue quota override', 'task-queue', 'worker intake capped by new limit']
  ]],
  ['external-dependency', 2, 'upstream', [
    ['checkout', 'payment provider timeouts', 'payment-gateway', 'authorization calls exceed deadline'],
    ['login', 'identity provider throttling', 'identity-provider', 'token endpoint returns 429'],
    ['delivery', 'carrier quote failures', 'carrier-api', 'carrier rejects quote requests'],
    ['geocode', 'map service unavailability', 'map-provider', 'map lookup returns 503'],
    ['catalog', 'partner feed truncation', 'partner-feed', 'feed closes before checksum'],
    ['notifications', 'SMS route failures', 'sms-provider', 'message acceptance stalls']
  ]],
  ['database-infrastructure', 2, 'store', [
    ['orders', 'connection pool saturation', 'orders-db', 'all pool slots checked out'],
    ['billing', 'replica delay', 'ledger-db', 'read watermark stalls'],
    ['search', 'disk queue saturation', 'search-index', 'write queue stalls'],
    ['uploads', 'storage node exhaustion', 'blob-store', 'free blocks drop sharply'],
    ['tasks', 'broker backlog', 'queue-broker', 'consumer offset falls behind'],
    ['feed', 'node memory pressure', 'compute-pool', 'container reclaimed under memory pressure']
  ]],
  ['conflicting', 1, 'store', [
    ['identity', 'database lock contention', 'identity-db', 'blocked writes share lock owner'],
    ['payments', 'ledger writer stalls', 'ledger-db', 'commit flush time spikes'],
    ['exports', 'queue leader instability', 'job-broker', 'leadership changes repeat'],
    ['reporting', 'warehouse workload saturation', 'warehouse', 'query admission queue grows'],
    ['pricing', 'cache eviction surge', 'price-cache', 'eviction count increases'],
    ['audit', 'storage IO contention', 'audit-store', 'flushes queue behind compaction']
  ]],
  ['insufficient', 1, 'unknown', [
    ['checkout', 'latency report with no spans', 'inventory', 'shoppers report slow checkout'],
    ['search', 'missing telemetry during collector restart', 'index', 'only collector activity is recorded'],
    ['reports', 'regional complaint without request IDs', 'warehouse', 'report perceived slow'],
    ['login', 'sparse response counts', 'identity', 'a small number of rejected requests'],
    ['media', 'incomparable snapshots', 'storage', 'one aggregate without baseline'],
    ['billing', 'scope of symptom unknown', 'ledger', 'isolated complaint about an invoice']
  ]],
  ['misleading-temporal', 1, 'upstream', [
    ['shipping', 'address provider degradation', 'address-api', 'address lookups time out'],
    ['receipts', 'receipt relay slowdown', 'mail-relay', 'accept latency increases'],
    ['search', 'index shard unavailability', 'index-router', 'shard requests fail'],
    ['catalog', 'supplier feed interruption', 'supplier-feed', 'stream ends before trailer'],
    ['login', 'directory lookup failure', 'directory', 'search deadline expires']
  ]],
  ['partial-failed-recovery', 1, 'config', [
    ['tasks', 'consumer rate setting mismatch', 'task-broker', 'consumer cap below arrival rate'],
    ['warehouse', 'query priority override', 'query-engine', 'interactive queries enter batch lane'],
    ['checkout', 'fallback policy mismatch', 'stock-adapter', 'fallback declines retryable responses'],
    ['notifications', 'batch size override', 'send-gateway', 'large request bursts rejected'],
    ['ledger', 'writer concurrency override', 'ledger-store', 'write queue concurrency reduced']
  ]]
];
