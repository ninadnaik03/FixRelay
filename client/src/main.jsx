import React, { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import HomePage from './HomePage.jsx';
import Navigation, { currentRoute } from './Navigation.jsx';
import { useReducedMotion } from './Motion.js';
import { analyticsPath, startPortfolioAnalytics } from './portfolio-analytics.js';
import BackToTop from './BackToTop.jsx';
import { loadDocumentation, loadCode0Usage } from './route-modules.js';
import './style.css';

const BenchmarkV5 = lazy(() => import('./BenchmarkV5.jsx'));
const PublicWorkspace = lazy(() => import('./PublicWorkspace.jsx'));
const Workspace = lazy(() => import('./Workspace.jsx'));
const Documentation = lazy(loadDocumentation);
const Code0Usage = lazy(loadCode0Usage);

class RouteErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main id="main" className="main"><div className="alert" role="alert">This page could not be loaded. Check your connection and try again.</div><button className="primary" onClick={() => window.location.reload()}>Retry page</button></main>;
    return this.props.children;
  }
}

function App() {
  const [route, setRoute] = useState(currentRoute);
  const trackedPath = analyticsPath(route);
  useEffect(() => { if (import.meta.env.VITE_ENABLE_PORTFOLIO_ANALYTICS === 'true') return startPortfolioAnalytics(trackedPath); }, [trackedPath]);
  const [motion, setMotion] = useState(() => localStorage.getItem('fixrelay-pause-motion') === 'true');
  const reduced = useReducedMotion();
  useEffect(() => {
    const navigate = () => setRoute(currentRoute());
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  useEffect(() => {
    if (navigator.connection?.saveData) return;
    const prefetch = () => { void loadDocumentation().catch(() => {}); };
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(prefetch, { timeout: 3500 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(prefetch, 1800);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    const pageTitle = { workspace: 'Workspace', docs: 'Documentation', 'code0-usage': 'Code0 Usage', 'benchmark-v5': 'V5 Benchmark', 'workspace-demo': 'Demo Workspace' }[route.page];
    document.title = pageTitle ? pageTitle + ' · FixRelay' : 'FixRelay · Incidents, understood.';
    if (route.page === 'docs' ? !route.anchor : route.page === 'code0-usage' ? !route.section : route.page !== 'home' || !route.section) window.scrollTo(0, 0);
  }, [route]);
  function saveMotion(value) {
    localStorage.setItem('fixrelay-pause-motion', String(value));
    setMotion(value);
  }
  return <>
    <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); const main = document.getElementById('main'); if (main) { main.tabIndex = -1; main.focus(); } }}>Skip to content</a>
    <Navigation key={route.page} route={route} motion={motion} setMotion={saveMotion}/>
    {route.page === 'home' ? <HomePage section={route.section} paused={motion || reduced} reduced={reduced} toggleMotion={() => saveMotion(!motion)}/> :
      <RouteErrorBoundary key={'route-' + route.page}><Suspense fallback={<main id="main"><p className="empty" role="status">Loading {route.page === 'workspace' ? 'workspace' : 'documentation'}…</p></main>}>
        {route.page === 'workspace' ? <Workspace section={route.section}/> : route.page === 'code0-usage' ? <Code0Usage anchor={route.section}/> : route.page === 'workspace-demo' ? <PublicWorkspace/> : route.page === 'benchmark-v5' ? <BenchmarkV5/> : <Documentation section={route.section} anchor={route.anchor}/>}
      </Suspense></RouteErrorBoundary>}
    <BackToTop page={route.page} reduced={reduced}/>
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
