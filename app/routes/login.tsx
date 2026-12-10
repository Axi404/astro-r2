import { redirect } from 'react-router';

import type { Route } from './+types/login';
import AppShell from '~/components/AppShell';
import LoginForm from '~/components/LoginForm';
import { isDemoMode } from '~/lib/demo.server';
import { getSafeNextPath, isAuthenticated } from '~/lib/session.server';

export const meta: Route.MetaFunction = () => [{ title: '登录 · Lightframe' }];

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const nextPath = getSafeNextPath(url.searchParams.get('next'));
  const demo = isDemoMode();

  if (!demo && (await isAuthenticated(request))) {
    throw redirect(nextPath);
  }

  return { nextPath, demo };
}

export default function LoginRoute({ loaderData }: Route.ComponentProps) {
  return (
    <AppShell demo={loaderData.demo}>
      <LoginForm nextPath={loaderData.nextPath} />
    </AppShell>
  );
}
