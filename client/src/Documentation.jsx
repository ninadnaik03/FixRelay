import React, { useEffect } from 'react';
import { chapterUrl } from './docs/blocks.jsx';
import { chapters, collections } from './docs/chapters.jsx';
import './docs/technical-docs.css';

export default function Documentation({ section, anchor }) {
  const index = Math.max(0, chapters.findIndex((chapter) => chapter.slug === section));
  const { title, slug, summary, sections, heading } = chapters[index];

  useEffect(() => {
    if (!anchor) return;
    const target = document.getElementById(anchor);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView();
  }, [anchor, slug]);

  return <main className="main docs technical-docs" id="main">
    <nav className="docs-nav" aria-label="Documentation chapters">
      <label><span>Documentation topics</span><select value={slug} onChange={(event) => { location.hash = chapterUrl(event.target.value); }}>
        {collections.map(([label, items]) => <optgroup key={label} label={label}>{items.map(({ title: name, slug: key }) => <option value={key} key={key}>{name}</option>)}</optgroup>)}
      </select></label>
      <div className="docs-quick"><a href="#/docs/quick-start">Quick start</a><a href="#/docs/api-reference">API reference</a><a href="#/docs/incident-intelligence-evaluation">V4 results</a><a href="#/code0-usage">Code0 Usage</a></div>
    </nav>
    <article className="docs-article" key={slug} aria-labelledby="doc-heading">
      <p className="breadcrumbs"><a href="#/docs">Documentation</a><span aria-hidden="true">/</span><span>{title}</span></p>
      <h1 id="doc-heading">{heading ?? title}</h1><p className="doc-lead">{summary}</p>
      <nav className="doc-contents" aria-label="On this page"><details open>
        <summary>On this page</summary><ul>{sections.map(({ id, title: name }) => <li key={id}>
          <a href={chapterUrl(slug, id)} aria-current={id === anchor ? 'location' : undefined}>{name}</a>
        </li>)}</ul>
      </details></nav>
      {sections.map(({ id, title: name, content }) => <section className="doc-section" key={id} id={id} tabIndex={-1} aria-labelledby={id + '-heading'}>
        <h2 id={id + '-heading'}>{name}</h2>{content}
      </section>)}
      <nav className="doc-pagination" aria-label="Previous and next chapters">
        {chapters[index - 1] && <a href={chapterUrl(chapters[index - 1].slug)}><small>← Previous</small>{chapters[index - 1].title}</a>}
        {chapters[index + 1] && <a href={chapterUrl(chapters[index + 1].slug)}><small>Next →</small>{chapters[index + 1].title}</a>}
      </nav>
      <details className="docs-index"><summary>All documentation chapters</summary><ul>{chapters.map(({ title: name, slug: key }) =>
        <li key={key}><a href={chapterUrl(key)} aria-current={key === slug ? 'page' : undefined}>{name}</a></li>)}</ul></details>
    </article>
  </main>;
}
