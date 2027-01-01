'use client';
import { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [toggled, setToggled] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setDark(document.documentElement.dataset.theme === 'dark'); }, []);

  function applyTheme(next: 'light' | 'dark') {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
    setDark(next === 'dark');
  }

  function toggle() {
    const next = dark ? 'light' : 'dark';
    const r = btnRef.current?.getBoundingClientRect();
    const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const y = r ? r.top + r.height / 2 : 0;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
    if (!prefersReduced && doc.startViewTransition) {
      const maxX = Math.max(x, window.innerWidth - x);
      const maxY = Math.max(y, window.innerHeight - y);
      const endRadius = Math.hypot(maxX, maxY);
      const transition = doc.startViewTransition(() => applyTheme(next));
      transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: next === 'light' ? 900 : 650,
            easing: 'cubic-bezier(.22,1,.36,1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      }).catch(() => {});
    } else {
      applyTheme(next);
    }
    setToggled(true);
  }

  return (
    <button ref={btnRef} className={dark ? 'tt is-dark' : 'tt is-light'} onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {dark
        ? <Moon key="moon" size={20} className={toggled ? 'tt-icon rise' : 'tt-icon'} />
        : <Sun key="sun" size={20} className={toggled ? 'tt-icon rise' : 'tt-icon'} />}
    </button>
  );
}
