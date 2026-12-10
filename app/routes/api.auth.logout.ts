import type { Route } from './+types/api.auth.logout';

import { isDemoMode } from '~/lib/demo.server';
import { destroyAuthenticatedSession } from '~/lib/session.server';

export async function action({ request }: Route.ActionArgs) {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
  };

  if (!isDemoMode()) {
    headers['Set-Cookie'] = await destroyAuthenticatedSession(request);
  }

  return Response.json(
    {
      success: true,
      redirectTo: '/login',
    },
    { headers }
  );
}
