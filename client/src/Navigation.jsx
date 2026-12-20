import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import logo from './logo.svg';
import { loadDocumentation, loadCode0Usage } from './route-modules.js';

export const repository = 'https://github.com/ninadnaik03/FixRelay';
const publicDemo = import.meta.env.VITE_PUBLIC_DEMO === '1';
const preloadDocs = () => { void loadDocumentation().catch(() => {}); };
const preloadCode0 = () => { void loadCode0Usage().catch(() => {}); };
export function currentRoute() {
  const hash = location.hash;
  if (/^#[a-f\d]{24}$/i.test(hash)) return { page: 'workspace', section: hash.slice(1) };
  const [page, section, anchor] = hash.slice(2).split('/');
  if (hash.startsWith('#/') && page === 'docs') return { page, section, anchor };
  if (hash.startsWith('#/') && ['workspace', 'code0-usage'].includes(page)) return { page, section };
  if (!hash && location.pathname.replace(/\/$/, '') === '/code0-usage') return { page: 'code0-usage' };
  return { page: 'home', section: ['#product', '#benchmarks', '#demo'].includes(hash) ? hash.slice(1) : '' };
}

export default function Navigation({ route, motion, setMotion }) {
  const [open, setOpen] = useState(false);
  const nav = useRef(null), toggle = useRef(null);
  const workspace = route.page === 'workspace';
  useEffect(() => {
    if (!open) return;
    const dialog = nav.current;
    dialog.showModal();
    return () => { dialog.close(); toggle.current?.focus({ preventScroll: true }); };
  }, [open]);
  useEffect(() => {
    const desktop = matchMedia('(min-width: 1241px)');
    const close = () => { if (desktop.matches) setOpen(false); };
    desktop.addEventListener('change', close);
    return () => desktop.removeEventListener('change', close);
  }, []);
  const links = workspace
    ? [['Workspace', '#/workspace'], ['Benchmarks', '#benchmarks'], ['Docs', '#/docs']]
    : [['Home', '#home'], ['Code0 Usage', '#/code0-usage'], ['Product', '#product'], ['Benchmarks', '#benchmarks'], ['Docs', '#/docs'], ['GitHub', repository]];
  const active = (label) => workspace ? label === 'Workspace' : label === 'Docs' ? route.page === 'docs' :
    label === 'Code0 Usage' ? route.page === 'code0-usage' : label === 'Home' ? route.page === 'home' && !route.section : (label === 'Product' && ['product', 'demo'].includes(route.section)) || label.toLowerCase() === route.section;
  const navLinks = links.map(([label, href]) => <a key={label} className={active(label) ? 'active' : ''} aria-current={active(label) ? 'page' : undefined}
    href={href} target={label === 'GitHub' ? '_blank' : undefined} rel={label === 'GitHub' ? 'noreferrer' : undefined}
    onPointerEnter={label === 'Docs' ? preloadDocs : label === 'Code0 Usage' ? preloadCode0 : undefined}
    onFocus={label === 'Docs' ? preloadDocs : label === 'Code0 Usage' ? preloadCode0 : undefined}
    onClick={() => setOpen(false)}>{label}{label === 'GitHub' && <Icon name="external" size={15}/>}</a>);
  const workspaceLink = <a className="primary" href="#/workspace" onClick={() => setOpen(false)}>{publicDemo ? 'Explore demo workspace' : 'Open workspace'} <Icon name="external" size={17}/></a>;
  const portfolioLink = <a className="portfolio-link" href="https://ninadnaik.dev/"><Icon name="left" size={16}/>Portfolio</a>;
  return <header className={'site-header' + (workspace ? ' workspace-header' : '')}>
    <div className="header-inner">
      <a href="#home" className="brand" aria-label="FixRelay home"><img src={logo} alt="" width="32" height="32"/><span className="brand-lockup"><strong>FixRelay</strong><small>Built for Frigga Cloud Labs</small></span></a>
      <nav className="desktop-nav" aria-label="Main navigation">{navLinks}</nav>
      <div className="desktop-action">{portfolioLink}<span className="action-divider" aria-hidden="true"/>{workspace ? publicDemo ? <span className="synthetic-tag">Synthetic demo</span> : <details className="local-menu"><summary>Local workspace <Icon name="down" size={15}/></summary>
        <div><a href="#/workspace">Investigations</a><a href="#/workspace/overview">Operational overview</a></div>
      </details> : workspaceLink}</div>
      <button type="button" className="nav-toggle" aria-label="Open navigation" aria-expanded={open} aria-controls="mobile-nav" ref={toggle} onClick={() => setOpen(true)}><Icon name="menu" size={27}/></button>
    </div>
    <dialog className="mobile-nav" id="mobile-nav" ref={nav} onCancel={(event) => { event.preventDefault(); setOpen(false); }}
      onClick={(event) => { if (event.currentTarget === event.target) setOpen(false); }}>
      {open && <nav aria-label="Mobile navigation"><button type="button" aria-label="Close navigation" onClick={() => setOpen(false)}>×</button>{navLinks}
        {workspace ? publicDemo ? <a href="#/docs/quick-start" onClick={() => setOpen(false)}>Run locally</a> : <a href="#/workspace/overview" onClick={() => setOpen(false)}>Operational overview</a> : workspaceLink}
        {portfolioLink}
        {!workspace && <label className="motion-setting"><input type="checkbox" checked={motion} onChange={(event) => setMotion(event.target.checked)}/> Pause animations</label>}
      </nav>}
    </dialog>
  </header>;
}
