'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';

export default function JoinGroupPage() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Find group by invite code
    const { data: group } = await supabase
      .from('groups')
      .select('id, name, emoji')
      .eq('invite_code', code.toUpperCase().trim())
      .single();

    if (!group) {
      setError(locale === 'it' ? 'Codice invito non valido' : 'Invalid invite code');
      setLoading(false);
      return;
    }

    // Check if already a member
    const { data: existing } = await supabase
      .from('group_members')
      .select('id')
      .eq('group_id', group.id)
      .eq('user_id', user.id)
      .single();

    if (existing) {
      router.push(`/groups/${group.id}`);
      return;
    }

    // Join
    const { error: joinError } = await supabase.from('group_members').insert({
      group_id: group.id,
      user_id: user.id,
      role: 'member',
    });

    if (joinError) {
      setError(joinError.message);
      setLoading(false);
      return;
    }

    // Award XP
    await supabase.from('xp_events').insert({
      user_id: user.id,
      event_type: 'JOIN_GROUP',
      xp_amount: 5,
      reference_id: group.id,
    });
    // Update profile XP
    const { data: currentProfile } = await supabase.from('profiles').select('xp').eq('id', user.id).single();
    if (currentProfile) {
      await supabase.from('profiles').update({ xp: currentProfile.xp + 5 }).eq('id', user.id);
    }

    router.push(`/groups/${group.id}`);
  }

  return (
    <div className="page">
      <button className="glass-btn glass-btn--sm mb-lg" onClick={() => router.push('/groups')}>
        ← {t('back', locale)}
      </button>

      <div className="glass-card" style={{ padding: 'var(--space-xl)' }}>
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-xl)' }}>
          <div style={{ fontSize: '3rem', marginBottom: 'var(--space-md)' }}>🔗</div>
          <h1 className="page__title">{t('groupsJoin', locale)}</h1>
          <p className="text-sm text-secondary mt-sm">{t('groupsEnterCode', locale)}</p>
        </div>

        <form onSubmit={handleJoin} className="flex flex-col gap-md">
          <input
            className="glass-input"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC123"
            required
            maxLength={8}
            style={{
              textAlign: 'center',
              fontSize: 'var(--font-size-xl)',
              fontWeight: 800,
              letterSpacing: '0.2em',
              fontFamily: 'monospace',
            }}
          />

          {error && (
            <div style={{ color: 'var(--accent-warning)', fontSize: 'var(--font-size-sm)', textAlign: 'center' }}>
              {error}
            </div>
          )}

          <button type="submit" className="glass-btn glass-btn--primary glass-btn--full glass-btn--lg" disabled={loading}>
            {loading ? <span className="spinner" /> : t('groupsJoinBtn', locale)}
          </button>
        </form>
      </div>
    </div>
  );
}
