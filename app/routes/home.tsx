import type { Route } from './+types/home';

import ImageUploader from '~/components/ImageUploader';

export const meta: Route.MetaFunction = () => [{ title: '上传 · Lightframe' }];

export default function HomeRoute() {
  return <ImageUploader />;
}
