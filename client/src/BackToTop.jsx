import React, { useEffect, useState } from 'react';
import { Icon } from './Icons.jsx';

export default function BackToTop({ page, reduced }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => {
      const hero = page === 'home' && document.querySelector('.hero');
      const threshold = hero ? hero.getBoundingClientRect().bottom + window.scrollY : 420;
      setVisible(window.scrollY > threshold);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, [page]);
  if (!visible) return null;
  function goTop() {
    const main = document.getElementById('main');
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
  }
  return <button type="button" className="back-to-top" aria-label="Back to top" onClick={goTop}><Icon name="up" size={20}/></button>;
}
