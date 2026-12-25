const sessionKey = 'nn_analytics_session_v2';
const visitorKey = 'nn_analytics_visitor_v2';
const sessionTimeout = 30 * 60_000;
const chapters = new Set(['introduction', 'quick-start', 'architecture', 'investigation-workflow', 'evidence-validation', 'reasoning-methodology', 'open-set-diagnosis', 'evidence-recommendations', 'github-verification', 'codezero-handoff', 'recovery-verification', 'replay', 'api-reference', 'benchmark-methodology', 'synthetic-benchmark', 'historical-v2', 'open-set-evaluation', 'incident-intelligence-evaluation', 'limitations', 'reproduction-instructions']);

export function analyticsPath(route) {
  if (route.page === 'docs') return '/fixrelay/docs/' + (chapters.has(route.section) ? route.section : 'introduction');
  if (route.page === 'code0-usage') return '/fixrelay/code0-usage';
  if (route.page === 'workspace') return '/fixrelay/workspace' + (route.section === 'overview' ? '/overview' : route.section ? '/investigation' : '');
  return '/fixrelay' + (['product', 'benchmarks', 'demo'].includes(route.section) ? '/' + route.section : '');
}

// Use the portfolio's existing anonymous visitor/session IDs and ingestion API.
// Only the public custom domain is tracked; development and preview visits are excluded.
export function startPortfolioAnalytics(path, browser = window) {
  const { location } = browser;
  if (!['ninadnaik.dev', 'www.ninadnaik.dev'].includes(location.hostname) || !/^\/fixrelay(?:\/|$)/.test(location.pathname)) return () => {};
  const { document, navigator, crypto } = browser;
  const validId = (id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id);
  let visitor, session, sessionStorage;
  try {
    const { localStorage } = browser;
    sessionStorage = browser.sessionStorage;
    visitor = localStorage.getItem(visitorKey);
    if (!validId(visitor)) { visitor = crypto.randomUUID(); localStorage.setItem(visitorKey, visitor); }
    session = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
  } catch { return () => {}; }
  const save = () => { try { sessionStorage.setItem(sessionKey, JSON.stringify(session)); } catch { /* analytics must never interrupt the app */ } };
  const renew = (now) => { session = { id: crypto.randomUUID(), lastActivityAt: now, activeSeconds: 0, qualified: false, alertSent: false }; save(); };
  if (!validId(session?.id) || !Number.isFinite(session.lastActivityAt) || Date.now() - session.lastActivityAt > sessionTimeout) renew(Date.now());
  let referrer = '';
  try { referrer = new URL(document.referrer).origin; } catch { /* direct visit */ }
  const send = (type, details = {}, ending = false) => {
    try {
      const body = JSON.stringify({ eventId: crypto.randomUUID(), sessionId: session.id, visitorId: visitor, type, pagePath: path, project: 'fixrelay', occurredAt: new Date().toISOString(), referrer, ...details });
      if (ending && navigator.sendBeacon?.('/api/analytics', new Blob([body], { type: 'application/json' }))) return;
      void browser.fetch('/api/analytics', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
    } catch { /* analytics must never interrupt the app */ }
  };
  let pageTracked = false, lastInput = Date.now(), lastTick = Date.now(), lastSave = 0;
  let active = !document.hidden && document.hasFocus();
  const scrollMarks = new Set();
  const enter = () => {
    if (document.hidden) return;
    const now = Date.now();
    if (now - session.lastActivityAt > sessionTimeout) { renew(now); pageTracked = false; scrollMarks.clear(); lastTick = now; }
    if (!pageTracked) {
      pageTracked = true; session.qualified = true;
      if (session.lastPagePath !== path || now - (session.lastPageAt || 0) >= 1500) {
        session.lastPagePath = path; session.lastPageAt = now;
        send('qualified_visit'); send('page_view'); send('project_open');
      }
    }
    session.lastActivityAt = now;
    if (now - lastSave >= 5000) { save(); lastSave = now; }
  };
  const flush = (ending = false) => {
    const now = Date.now();
    const seconds = active && now - lastInput <= 60_000 ? Math.max(0, Math.min(30, Math.round((now - lastTick) / 1000))) : 0;
    lastTick = now;
    if (!session.qualified) return;
    if (seconds) { session.activeSeconds = (session.activeSeconds || 0) + seconds; save(); }
    if (ending || seconds) send(ending ? 'session_end' : 'engagement', { activeSeconds: seconds }, ending);
    if (!ending && seconds && session.activeSeconds >= 25 && !session.alertSent) { session.alertSent = true; save(); send('visit_alert'); }
  };
  const activity = () => { if (!document.hidden && document.hasFocus()) { enter(); lastInput = Date.now(); active = true; } };
  const visibility = () => { flush(); active = !document.hidden && document.hasFocus(); if (!document.hidden) enter(); if (active) lastInput = Date.now(); };
  const scroll = () => {
    activity();
    const distance = document.documentElement.scrollHeight - browser.innerHeight;
    if (document.hidden || distance <= 0 || !session.qualified) return;
    const percent = 100 * browser.scrollY / distance;
    for (const mark of [25, 50, 75, 100]) if (percent >= mark && !scrollMarks.has(mark)) { scrollMarks.add(mark); send('scroll_depth', { scrollPercent: mark }); }
  };
  const click = (event) => {
    activity();
    if (document.hidden || !session.qualified) return;
    if (event.target?.closest?.('.walkthrough-play')) { send('cta_click', { target: 'fixrelay-video' }); return; }
    const anchor = event.target?.closest?.('a');
    if (!anchor?.href) return;
    try {
      const url = new URL(anchor.href);
      if (url.hostname === 'github.com') send('github_click', { target: 'github.com/ninadnaik03/FixRelay' });
      else if (url.origin !== location.origin) send('external_project_link', { target: url.hostname });
      else if (url.hash) send('cta_click', { target: 'fixrelay-navigation' });
    } catch { /* ignore invalid links */ }
  };
  const end = () => { flush(true); active = false; };
  const inputs = ['pointerdown', 'keydown', 'touchstart'];
  enter();
  const timer = browser.setInterval(() => { if (!document.hidden && document.hasFocus()) flush(); }, 15_000);
  for (const event of inputs) browser.addEventListener(event, activity, { passive: true });
  browser.addEventListener('scroll', scroll, { passive: true });
  browser.addEventListener('focus', visibility); browser.addEventListener('blur', visibility); browser.addEventListener('pagehide', end);
  document.addEventListener('visibilitychange', visibility); document.addEventListener('click', click);
  return () => {
    flush(); save(); browser.clearInterval(timer);
    for (const event of inputs) browser.removeEventListener(event, activity);
    browser.removeEventListener('scroll', scroll); browser.removeEventListener('focus', visibility); browser.removeEventListener('blur', visibility); browser.removeEventListener('pagehide', end);
    document.removeEventListener('visibilitychange', visibility); document.removeEventListener('click', click);
  };
}
