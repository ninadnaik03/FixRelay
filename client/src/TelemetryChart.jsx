import React, { useId, useLayoutEffect, useRef, useState } from 'react';

const concise = (v) => Number(v.toPrecision(3)).toLocaleString('en-US');
export function metricValue(value, unit) {
  if (value == null) return '—';
  return unit === 'ms' && value >= 1000 ? concise(value / 1000) + ' s' : concise(value) + (unit ? ' ' + unit : '');
}

export default function TelemetryChart({ points, unit, title, marker, simulated = false, animateReveal = false, limit, selected }) {
  const name = useId(), shade = useId(), healthy = useId(), clip = useId();
  const [focus, setFocus] = useState(null);
  const [width, setWidth] = useState(486);
  const svg = useRef(null);
  const valid = points.length >= 2 && points[0].time !== points.at(-1).time;
  useLayoutEffect(() => {
    if (simulated || !valid) return;
    const update = () => setWidth(svg.current?.clientWidth || 486);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, [simulated, valid]);
  if (!valid) return <p className="empty">Add comparable measurements at distinct times to show a trend.</p>;
  const start = points[0].time, end = points.at(-1).time, duration = end - start || 1;
  const maximum = Math.max(...points.map((p) => p.value));
  const minimum = Math.min(...points.map((p) => p.value));
  const spacing = Math.max(1e-10, (maximum - Math.min(0, minimum)) / 5);
  const magnitude = Math.pow(10, Math.floor(Math.log10(spacing)));
  const step = ([1, 2, 2.5, 5, 10].find((value) => value >= spacing / magnitude) ?? 10) * magnitude;
  const top = Math.ceil(maximum / step) * step || step;
  const bottom = Math.min(0, Math.floor(minimum / step) * step);
  const tickCount = Math.min(7, Math.round((top - bottom) / step) + 1);
  const axisLabel = (value) => unit === 'ms' && maximum >= 1000 ? concise(value / 1000) + ' s' : metricValue(value, unit);
  const inset = width < 400 ? 44 : 52, edge = width - 15;
  const x = (time) => inset + (edge - inset) * (time - start) / duration;
  const y = (value) => 175 - 142 * (value - bottom) / (top - bottom || 1);
  const data = points.slice(0, limit ?? points.length);
  const rendered = animateReveal ? points : data;
  const split = marker?.recovered ? rendered.findIndex((p) => p.time >= marker.time) : -1;
  const series = (values) => values.map((p, i) => (i ? 'L' : 'M') + x(p.time).toFixed(2) + ' ' + y(p.value).toFixed(2)).join(' ');
  const area = (values) => series(values) + ' L' + x(values.at(-1).time) + ' 175 L' + x(values[0].time) + ' 175 Z';
  const segments = split > 0 ? [rendered.slice(0, split + 1), rendered.slice(split)] : [rendered];
  const target = data[focus ?? selected];
  const timeLabel = (value) => new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false, ...(simulated ? { timeZone: 'UTC' } : {}) }).format(value);
  const mark = marker && marker.time >= start && marker.time <= end ? x(marker.time) : null;
  const markerLeft = Math.min(width - 73, Math.max(inset + 1, mark - 35));
  return <div className="telemetry" role="group" aria-label={title}>
    <svg ref={svg} viewBox={'0 0 ' + width + ' 214'} role="img" aria-labelledby={name}>
      <title id={name}>{title}. {data.length} recorded samples. {target ? metricValue(target.value, unit) + ' at ' + timeLabel(target.time) : ''}</title>
      <defs>{[[shade, 'var(--peach)'], [healthy, 'var(--sage)']].map(([id, color]) =>
        <linearGradient id={id} key={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".2"/><stop offset="1" stopColor={color} stopOpacity=".03"/></linearGradient>)}</defs>
      {animateReveal && <defs><clipPath id={clip}><rect x={inset} y="0" height="190" className="simulated-reveal" style={{ width: x(data.at(-1).time) - inset }}/></clipPath></defs>}
      {Array.from({ length: tickCount }, (_, index) => {
        const value = bottom + step * index, line = y(value);
        return <g key={index}><line x1={inset} y1={line} x2={edge} y2={line} className="plot-grid"/><text x={inset - 5} y={line + 4} textAnchor="end">{axisLabel(value)}</text></g>;
      })}
      <path d={'M' + inset + ' 33V175H' + edge} className="plot-axis"/>
      {Array.from({ length: width >= 600 ? 8 : 5 }, (_, index) => {
        const time = start + duration * index / (width >= 600 ? 7 : 4);
        return <text key={index} x={x(time)} y="198" textAnchor="middle">{timeLabel(time)}</text>;
      })}
      {segments.filter((s) => s.length).map((values, index) => <g key={index} clipPath={animateReveal ? `url(#${clip})` : undefined}>
        <path d={area(values)} fill={'url(#' + (index ? healthy : shade) + ')'}/>
        <path d={series(values)} fill="none" stroke={index ? 'var(--sage)' : 'var(--peach)'} strokeWidth="2.1" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
      </g>)}
      {mark !== null && <g><path d={'M' + mark + ' 27V175'} className="plot-marker"/>
        <rect x={markerLeft} y="5" width="70" height="21" rx="4" className="plot-label"/>
        <text x={markerLeft + 35} y="20" textAnchor="middle">{marker.label}</text></g>}
      {target && <circle cx={x(target.time)} cy={y(target.value)} r="4" className="plot-point" data-point="true"/>}
    </svg>
    {!simulated && <details className="chart-inspector"><summary>Inspect recorded samples</summary><label><span>{target ? metricValue(target.value, unit) + ' at ' + timeLabel(target.time) : 'Use the range control to choose a sample'}</span>
      <input aria-label="Recorded sample" type="range" min="0" max={points.length - 1} value={Math.min(focus ?? points.length - 1, points.length - 1)} onChange={(event) => setFocus(Number(event.target.value))}/></label></details>}
  </div>;
}
