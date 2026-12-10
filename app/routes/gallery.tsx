import type { Route } from './+types/gallery';

import ImageGallery from '~/components/ImageGallery';

export const meta: Route.MetaFunction = () => [{ title: '图库 · Lightframe' }];

export default function GalleryRoute() {
  return <ImageGallery />;
}
