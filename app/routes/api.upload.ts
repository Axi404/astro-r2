import type { Route } from './+types/api.upload';
import mimeTypes from 'mime-types';

import { isDemoMode, uploadDemoMedia } from '~/lib/demo.server';
import { isAllowedUploadType } from '~/lib/media';
import { getMaxFileSize, uploadImage } from '~/lib/r2.server';
import { ensureAuthenticatedApiRequest } from '~/lib/session.server';

export async function action({ request }: Route.ActionArgs) {
  const authError = await ensureAuthenticatedApiRequest(request);
  if (authError) {
    return authError;
  }

  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return Response.json(
        { error: 'No file provided' },
        {
          status: 400,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    const maxSize = getMaxFileSize();
    if (file.size > maxSize) {
      return Response.json(
        { error: `File size exceeds limit of ${Math.round(maxSize / 1024 / 1024)}MB` },
        {
          status: 400,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    const resolvedMimeType =
      file.type || (typeof mimeTypes.lookup(file.name) === 'string' ? (mimeTypes.lookup(file.name) as string) : '');

    if (!isAllowedUploadType(resolvedMimeType)) {
      return Response.json(
        { error: 'Invalid file type. Only images and MP4/WebM videos are allowed.' },
        {
          status: 400,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    const uploadOptions = {
      useHashName: formData.get('useHashName') === 'true',
    };

    const imageInfo = isDemoMode()
      ? await uploadDemoMedia(file, uploadOptions)
      : await uploadImage(file, uploadOptions);

    return Response.json(
      {
        success: true,
        data: imageInfo,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Upload error:', error);
    return Response.json(
      {
        error: 'Upload failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
