import { Outlet } from 'react-router';

import type { Route } from './+types/_app';
import AppShell from '~/components/AppShell';
import { isDemoMode } from '~/lib/demo.server';
import { requireAuthenticatedRequest } from '~/lib/session.server';

export async function loader({ request }: Route.LoaderArgs) {
  await requireAuthenticatedRequest(request);
  return { demo: isDemoMode() };
}

export default function ProtectedAppLayout({ loaderData }: Route.ComponentProps) {
  return (
    <AppShell authenticated demo={loaderData.demo}>
      <Outlet />
    </AppShell>
  );
}
