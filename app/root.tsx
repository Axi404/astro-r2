import type { ReactNode } from 'react';
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from 'react-router';

import type { Route } from './+types/root';
import './app.css';

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('lf-theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export const links: Route.LinksFunction = () => [
  {
    rel: 'preload',
    href: '/fonts/adventor-todo-regular.woff2',
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  },
  {
    rel: 'preload',
    href: '/fonts/adventor-todo-bold.woff2',
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  },
  { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
];

export const meta: Route.MetaFunction = () => [
  { title: 'Lightframe' },
  { name: 'description', content: 'Minimal private R2 media host.' },
  { name: 'theme-color', content: '#fafbfd' },
];

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = '应用出错';
  let details = '发生了未预期的错误。';
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? '页面不存在' : `错误 ${error.status}`;
    details = error.statusText || details;
  } else if (import.meta.env.DEV && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="mx-auto max-w-[720px] px-6 py-20">
      <div className="card p-8">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-[hsl(var(--faint))]">
          Error
        </p>
        <h1 className="mt-3 text-2xl font-bold text-[hsl(var(--fg))]">{message}</h1>
        <p className="mt-2 text-sm text-[hsl(var(--muted-fg))]">{details}</p>
        {stack ? (
          <pre className="mt-5 overflow-x-auto rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4 text-xs text-[hsl(var(--muted-fg))]">
            <code>{stack}</code>
          </pre>
        ) : null}
      </div>
    </main>
  );
}
