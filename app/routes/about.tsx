import type { Route } from './+types/about';

const SPEC_ROWS = [
  { label: '图片格式', value: 'JPG / PNG / WebP / GIF / SVG' },
  { label: '视频格式', value: 'MP4 / WebM' },
  { label: '压缩策略', value: 'JPG / PNG 浏览器端转 WebP；GIF / SVG / 视频原样上传' },
  { label: '快捷操作', value: '全局 Ctrl/Cmd + V 粘贴图片，Esc 关闭预览' },
  { label: '架构', value: 'React Router · Vercel · Cloudflare R2' },
];

export const meta: Route.MetaFunction = () => [{ title: '说明 · Lightframe' }];

export default function AboutRoute() {
  return (
    <div className="space-y-10 pt-2">
      <section className="section-block">
        <div className="pt-2">
          <h1 className="text-xl font-bold tracking-[-0.01em] text-[hsl(var(--fg))]">说明</h1>
        </div>

        <div className="card divide-y divide-[hsl(var(--border))]">
          {SPEC_ROWS.map((row) => (
            <div
              key={row.label}
              className="grid gap-1 px-5 py-3.5 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-baseline sm:gap-4"
            >
              <span className="text-[13px] text-[hsl(var(--muted-fg))]">{row.label}</span>
              <span className="text-[14px] text-[hsl(var(--fg))]">{row.value}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
