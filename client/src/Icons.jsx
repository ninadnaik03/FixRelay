import React from 'react';

const paths = {
  menu: <path d="M3 5h18M3 12h18M3 19h18"/>, arrow: <path d="M3 12h17m-6-6 6 6-6 6"/>,
  left: <path d="M20 12H4m6-6-6 6 6 6"/>, up: <path d="M12 20V4m-6 6 6-6 6 6"/>,
  external: <path d="M6 18 18 6M8 6h10v10"/>, play: <path d="m7 4 14 8-14 8z"/>,
  plus: <path d="M12 4v16M4 12h16"/>, check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  chevron: <path d="m9 5 7 7-7 7"/>, down: <path d="m5 9 7 7 7-7"/>,
  cube: <path d="m12 2 9 5v10l-9 5-9-5V7zm-9 5 9 5 9-5m-9 5v10"/>,
  cart: <><path d="M2 3h3l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
  card: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M3 10h18M6 15h4"/></>,
  code: <path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-16-4 20"/>,
  activity: <path d="m2 16 6-7 5 4 9-9"/>, rollback: <path d="M4 5v6h6m-6 0a8 8 0 1 1 3 8"/>,
  log: <path d="M5 2h11l3 3v17H5zm3 7h8m-8 4h8m-8 4h5"/>,
  alert: <path d="M12 3 2 21h20zM12 9v5m0 3v1"/>,
};

export function Icon({ name, size = 20 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
