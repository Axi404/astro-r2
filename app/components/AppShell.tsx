import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { FrameIcon, MoonIcon, SunIcon } from './Icons';
import LogoutButton from './LogoutButton';

interface AppShellProps {
  authenticated?: boolean;
  demo?: boolean;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: '上传' },
  { to: '/gallery', label: '图库' },
  { to: '/about', label: '说明' },
] as const;

export default function AppShell({
  authenticated = false,
  demo = false,
  children,
}: AppShellProps) {
  const location = useLocation();
  const [notTop, setNotTop] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const navRef = useRef<HTMLElement>(null);
  const navLinkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const hasMeasuredNavRef = useRef(false);
  const [navIndicator, setNavIndicator] = useState<{ left: number; width: number } | null>(null);
  const [navAnimate, setNavAnimate] = useState(false);

  const currentPath =
    location.pathname === '/gallery' || location.pathname === '/about'
      ? location.pathname
      : '/';
  const activeNavIndex = NAV_ITEMS.findIndex((item) => item.to === currentPath);

  const measureNav = useCallback(() => {
    const activeEl = activeNavIndex >= 0 ? navLinkRefs.current[activeNavIndex] : null;
    if (!activeEl) {
      setNavIndicator(null);
      return;
    }

    const next = {
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
    };

    setNavIndicator((prev) =>
      prev && prev.left === next.left && prev.width === next.width ? prev : next
    );

    if (!hasMeasuredNavRef.current) {
      hasMeasuredNavRef.current = true;
      requestAnimationFrame(() => setNavAnimate(true));
    }
  }, [activeNavIndex]);

  useLayoutEffect(() => {
    if (!authenticated) return;
    measureNav();
  }, [authenticated, measureNav]);

  useEffect(() => {
    if (!authenticated || !navRef.current || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => measureNav());
    observer.observe(navRef.current);
    navLinkRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [authenticated, measureNav]);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));

    const onScroll = () => {
      setNotTop(window.scrollY > 12);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.classList.toggle('dark', nextDark);
    setIsDark(nextDark);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', nextDark ? '#0b0b10' : '#fafbfd');
    }

    // Flush the atomic theme repaint before re-enabling hover/slide transitions.
    void root.offsetHeight;
    requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });

    try {
      localStorage.setItem('lf-theme', nextDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  return (
    <div className="min-h-screen">
      <header className={`site-header ${notTop ? 'not-top' : ''}`}>
        <div className="mx-auto w-full max-w-[1040px] px-5 sm:px-8">
          <div className="site-header-bar">
            <div className="flex items-center gap-2.5">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-[17px] font-bold tracking-[-0.01em] text-[hsl(var(--fg))] no-underline"
              >
                <FrameIcon className="h-[18px] w-[18px]" />
                <span>Lightframe</span>
              </Link>
              {demo ? (
                <span className="rounded-full border border-[hsl(var(--border))] px-2 py-0.5 font-mono text-[11px] leading-4 text-[hsl(var(--muted-fg))]">
                  demo
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              {authenticated ? (
                <nav
                  ref={navRef}
                  className="relative flex items-center gap-1"
                  aria-label="主导航"
                >
                  {navIndicator ? (
                    <span
                      aria-hidden="true"
                      className={`nav-pill-thumb ${navAnimate ? 'nav-pill-thumb-animated' : ''}`}
                      style={{
                        width: `${navIndicator.width}px`,
                        transform: `translate3d(${navIndicator.left}px, 0, 0)`,
                      }}
                    />
                  ) : null}
                  {NAV_ITEMS.map((item, index) => {
                    const active = currentPath === item.to;
                    return (
                      <Link
                        key={item.to}
                        ref={(el) => {
                          navLinkRefs.current[index] = el;
                        }}
                        to={item.to}
                        className={[
                          'relative z-10 inline-flex h-9 items-center rounded-lg px-3.5 text-[13.5px] font-medium no-underline',
                          active
                            ? navIndicator
                              ? 'text-[hsl(var(--fg))]'
                              : 'bg-[hsl(var(--secondary))] text-[hsl(var(--fg))]'
                            : 'text-[hsl(var(--muted-fg))] hover:text-[hsl(var(--fg))]',
                        ].join(' ')}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              ) : null}

              <button
                type="button"
                onClick={toggleTheme}
                className="btn btn-icon btn-ghost"
                title={isDark ? '切换浅色' : '切换深色'}
                aria-label={isDark ? '切换浅色' : '切换深色'}
              >
                {isDark ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
              </button>

              {authenticated ? <LogoutButton /> : null}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1040px] px-5 pb-20 pt-4 sm:px-8">
        {children}
      </main>
    </div>
  );
}
