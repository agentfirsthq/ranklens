import { useState, type SubmitEvent } from 'react';
import { adminToken, api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [token, setToken] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    const value = token.trim();
    if (!value) return;
    setChecking(true);
    setError(null);
    try {
      await api.checkToken(value);
      adminToken.set(value);
      onSignedIn();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? 'That token doesn’t match ADMIN_TOKEN.' : String(err));
      setChecking(false);
    }
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}logo-mark.svg`} width={28} height={28} alt="" />
          <h1 className="text-lg font-semibold">RankLens</h1>
        </div>
        <p className="text-sm text-muted-foreground">Enter the access token to view rankings and edit keywords.</p>
        <Input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="ADMIN_TOKEN"
          aria-label="Access token"
          autoComplete="current-password"
          autoFocus
          disabled={checking}
        />
        <Button type="submit" className="w-full" disabled={checking || !token.trim()}>
          {checking ? 'Checking…' : 'Sign in'}
        </Button>
        <p role={error ? 'alert' : undefined} className={cn('text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>
          {error ?? 'Stored in this browser only.'}
        </p>
      </form>
    </main>
  );
}
