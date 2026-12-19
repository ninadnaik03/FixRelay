import React, { useId, useState } from 'react';

export const repo = 'https://github.com/ninadnaik03/FixRelay';
export const sourceUrl = (path, ref = 'main') => repo + '/blob/' + ref + '/' + path;
export const chapterUrl = (slug, anchor) => '#/docs/' + slug + (anchor ? '/' + anchor : '');
export const section = (id, title, content) => ({ id, title, content });

export function DocLink({ to, anchor, children }) {
  return <a href={chapterUrl(to, anchor)}>{children}</a>;
}

export function Source({ path, children, refName }) {
  return <a href={sourceUrl(path, refName)}>{children ?? path}</a>;
}

export function Sources({ paths }) {
  return <ul className="doc-source-list" aria-label="Implementation references">{paths.map((path) => <li key={path}><Source path={path}/></li>)}</ul>;
}

export function CodeBlock({ children, label = 'Copy' }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(children); setStatus('Copied'); }
    catch { setStatus('Clipboard unavailable. Select the text to copy.'); }
  }
  return <div className="docs-code"><div><button type="button" onClick={copy} aria-label={label}>Copy</button><span role="status">{status}</span></div>
    <pre tabIndex={0} aria-label="Code example"><code>{children}</code></pre></div>;
}

export function Table({ caption, headings, rows }) {
  return <div className={'doc-table' + (headings.length > 2 ? ' doc-table-wide' : '')} role="region" aria-label={caption} tabIndex={0}>
    <table role="table"><caption>{caption}</caption><thead role="rowgroup"><tr role="row">{headings.map((name) => <th key={name} role="columnheader" scope="col">{name}</th>)}</tr></thead>
      <tbody role="rowgroup">{rows.map(([label, ...cells], index) => <tr role="row" key={index}><th role="rowheader" scope="row">{label}</th>
        {cells.map((cell, column) => <td role="cell" key={column}><span className="doc-mobile-cell-label" aria-hidden="true">{headings[column + 1]}</span>{cell}</td>)}</tr>)}</tbody></table>
  </div>;
}

export function Connector() {
  return <svg className="doc-connector" aria-hidden="true" width="22" height="14" viewBox="0 0 22 14" fill="none">
    <path d="M1 7h19" stroke="var(--strong-line)"/><path d="m15 2 5 5-5 5" stroke="var(--peach)" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

export function Flow({ title, steps, caption }) {
  const [selected, select] = useState(0);
  const id = useId();
  const [label, detail] = steps[selected];
  return <figure className="doc-figure doc-flow"><figcaption>{title}</figcaption>
    <ol className="doc-flow-steps" aria-label={title} style={{ '--doc-steps': steps.length }}>
      {steps.map(([name], index) => <li key={name}>
        <button type="button" aria-pressed={selected === index} aria-controls={id} onClick={() => select(index)}><span>{index + 1}</span>{name}</button>
        {index < steps.length - 1 && <Connector/>}</li>)}
    </ol>
    <p className="doc-flow-detail" id={id} aria-live="polite"><strong>{label}.</strong> {detail}</p>
    {caption && <small>{caption}</small>}
    <details className="doc-transcript"><summary>Read all steps</summary><ol>{steps.map(([name, description]) => <li key={name}><strong>{name}.</strong> {description}</li>)}</ol></details>
  </figure>;
}

export function Note({ title, children }) {
  return <aside className="doc-note"><strong>{title}</strong><p>{children}</p></aside>;
}

export function Choices({ label, options, selected, onChange }) {
  const group = useId();
  return <fieldset className="doc-choices"><legend>{label}</legend>
    {options.map((option, index) => <label key={option}><input type="radio" name={group} value={index} checked={index === selected}
      onChange={() => onChange(index)}/><span>{option}</span></label>)}
  </fieldset>;
}
