import { useState } from 'react';

import { LogoutIcon } from './Icons';

export default function LogoutButton() {
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);

    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
      });
    } catch (error) {
      console.error('Logout failed:', error);
    } finally {
      window.location.assign('/login');
    }
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className="btn btn-ghost px-2.5 text-[hsl(var(--muted-fg))]"
      title="退出登录"
    >
      <LogoutIcon className="h-4 w-4" />
      <span className="hidden sm:inline">{loading ? '退出中' : '退出'}</span>
    </button>
  );
}
