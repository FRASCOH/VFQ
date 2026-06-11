'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { t, getLocale } from '@/lib/i18n';

export default function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const locale = getLocale();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const supabase = createClient();
    const { error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username: username.toLowerCase().replace(/[^a-z0-9_]/g, ''),
          full_name: fullName,
        },
      },
    });

    if (authError) {
      setError(authError.message);
      setLoading(false);
      return;
    }

    setSuccess(true);
    setLoading(false);
    
    // Try to auto-login
    setTimeout(() => {
      router.push('/home');
      router.refresh();
    }, 1500);
  };

  return (
    <div className="page page--auth">
      <div className="glass-card auth-card">
        <div className="auth-card__logo">
          <div className="auth-card__logo-text">VFQ</div>
          <div className="auth-card__logo-subtitle">{t('appTagline', locale)}</div>
        </div>

        {success ? (
          <div className="text-center" style={{ padding: 'var(--space-xl)' }}>
            <div style={{ fontSize: '3rem', marginBottom: 'var(--space-md)' }}>🎉</div>
            <p>{t('authRegisterSuccess', locale)}</p>
          </div>
        ) : (
          <>
            <form className="auth-card__form" onSubmit={handleRegister}>
              <div className="glass-input-group">
                <label htmlFor="register-username">{t('authUsername', locale)}</label>
                <input
                  id="register-username"
                  className="glass-input"
                  type="text"
                  placeholder="il_tuo_username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  maxLength={20}
                  pattern="[a-zA-Z0-9_]+"
                  autoComplete="username"
                />
              </div>

              <div className="glass-input-group">
                <label htmlFor="register-fullname">{t('authFullName', locale)}</label>
                <input
                  id="register-fullname"
                  className="glass-input"
                  type="text"
                  placeholder="Mario Rossi"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                />
              </div>

              <div className="glass-input-group">
                <label htmlFor="register-email">{t('authEmail', locale)}</label>
                <input
                  id="register-email"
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
                <label htmlFor="register-password">{t('authPassword', locale)}</label>
                <input
                  id="register-password"
                  className="glass-input"
                  type="password"
                  placeholder="Minimo 6 caratteri"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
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
                  t('authRegister', locale)
                )}
              </button>
            </form>

            <div className="auth-card__footer">
              {t('authHaveAccount', locale)}{' '}
              <Link href="/auth/login">{t('authLogin', locale)}</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
