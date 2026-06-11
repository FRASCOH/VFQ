'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { t, getLocale } from '@/lib/i18n';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const locale = getLocale();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) {
      setError(authError.message);
      setLoading(false);
      return;
    }

    router.push('/home');
    router.refresh();
  };

  return (
    <div className="page page--auth">
      <div className="glass-card auth-card">
        <div className="auth-card__logo">
          <div className="auth-card__logo-text">VFQ</div>
          <div className="auth-card__logo-subtitle">{t('appTagline', locale)}</div>
        </div>

        <form className="auth-card__form" onSubmit={handleLogin}>
          <div className="glass-input-group">
            <label htmlFor="login-email">{t('authEmail', locale)}</label>
            <input
              id="login-email"
              className="glass-input"
              type="email"
              placeholder="nome@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="glass-input-group">
            <label htmlFor="login-password">{t('authPassword', locale)}</label>
            <input
              id="login-password"
              className="glass-input"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div style={{ color: 'var(--accent-warning)', fontSize: 'var(--font-size-sm)' }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="glass-btn glass-btn--primary glass-btn--full glass-btn--lg"
            disabled={loading}
          >
            {loading ? (
              <span className="spinner" />
            ) : (
              t('authLogin', locale)
            )}
          </button>
        </form>

        <div className="auth-card__footer">
          {t('authNoAccount', locale)}{' '}
          <Link href="/auth/register">{t('authRegister', locale)}</Link>
        </div>
      </div>
    </div>
  );
}
