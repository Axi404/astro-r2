import { type FormEvent, useState } from 'react';

interface LoginFormProps {
  nextPath?: string;
}

export default function LoginForm({ nextPath = '/' }: LoginFormProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!password.trim()) {
      setError('请输入密码');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          password,
          next: nextPath,
        }),
      });

      const data = (await response
        .json()
        .catch(() => ({}))) as { error?: string; redirectTo?: string };

      if (response.ok) {
        window.location.assign(data.redirectTo || nextPath || '/');
        return;
      }

      setError(data.error || '登录失败');
    } catch {
      setError('网络错误，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[360px] pt-16 sm:pt-24">
      <section className="card p-6 sm:p-7">
        <h1 className="text-lg font-bold tracking-[-0.01em] text-[hsl(var(--fg))]">登录</h1>

        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-[13px] font-medium text-[hsl(var(--muted-fg))]"
            >
              密码
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              className="input-field block w-full px-3"
              placeholder="管理员密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              autoFocus
            />
          </div>

          {error ? (
            <div className="rounded-lg border border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-bg))] px-3 py-2 text-[13px] text-[hsl(var(--danger))]">
              {error}
            </div>
          ) : null}

          <button type="submit" disabled={loading} className="btn btn-primary w-full">
            {loading ? '验证中...' : '进入'}
          </button>
        </form>
      </section>
    </div>
  );
}
