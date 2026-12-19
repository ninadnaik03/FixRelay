import React, { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import HomePage from './HomePage.jsx';
import Navigation, { currentRoute } from './Navigation.jsx';
import { useReducedMotion } from './Motion.js';
import './style.css';

const Workspace = lazy(() => import('./Workspace.jsx'));
const Documentation = lazy(() => import('./Documentation.jsx'));
const Code0Usage = lazy(() => import('./docs/Code0Usage.jsx'));

function App() {
  const [route, setRoute] = useState(currentRoute);
  const [motion, setMotion] = useState(() => localStorage.getItem('fixrelay-pause-motion') === 'true');
  const reduced = useReducedMotion();
  useEffect(() => {
    const navigate = () => setRoute(currentRoute());
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  useEffect(() => {
    const pageTitle = { workspace: 'Workspace', docs: 'Documentation', 'code0-usage': 'Code0 Usage' }[route.page];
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
      <Suspense fallback={<main id="main"><p className="empty" role="status">Loading {route.page === 'workspace' ? 'workspace' : 'documentation'}…</p></main>}>
        {route.page === 'workspace' ? <Workspace section={route.section}/> : route.page === 'code0-usage' ? <Code0Usage anchor={route.section}/> : <Documentation section={route.section} anchor={route.anchor}/>}
      </Suspense>}
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
