'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';
import type { Poll } from '@/lib/types';

export default function PollsPage() {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'closed'>('active');
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();

  useEffect(() => {
    loadPolls();
  }, [activeTab]);

  async function loadPolls() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: memberData } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', user.id);

    if (memberData && memberData.length > 0) {
      const groupIds = memberData.map(m => m.group_id);
      const { data: pollData } = await supabase
        .from('polls')
        .select('*, groups(name, emoji)')
        .in('group_id', groupIds)
        .eq('status', activeTab === 'active' ? 'active' : 'closed')
        .order('created_at', { ascending: false });

      if (pollData) setPolls(pollData as unknown as Poll[]);
    }
    setLoading(false);
  }

  return (
    <div className="page">
      <div className="page__header">
        <div className="page__title">{t('pollsTitle', locale)}</div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          className={`tab ${activeTab === 'active' ? 'tab--active' : ''}`}
          onClick={() => setActiveTab('active')}
        >
          {t('pollsActive', locale)}
        </button>
        <button
          className={`tab ${activeTab === 'closed' ? 'tab--active' : ''}`}
          onClick={() => setActiveTab('closed')}
        >
          {t('pollsClosed', locale)}
        </button>
      </div>

      {loading ? (
        <div className="page-loading" style={{ minHeight: '30dvh' }}>
          <div className="spinner spinner--lg" />
        </div>
      ) : polls.length > 0 ? (
        <div className="card-stack">
          {polls.map((poll) => {
            const groupInfo = poll.groups as unknown as { name: string; emoji: string };
            return (
              <div
                key={poll.id}
                className="glass-card glass-card--interactive glass-card--glow-purple"
                style={{ padding: 'var(--space-md)' }}
                onClick={() => router.push(`/polls/${poll.id}`)}
              >
                <div className="flex items-center gap-sm mb-md">
                  <span style={{ fontSize: '1.5rem' }}>{groupInfo?.emoji || '📊'}</span>
                  <div style={{ flex: 1 }}>
                    <div className="font-semibold">{poll.title}</div>
                    <div className="text-xs text-secondary">
                      {groupInfo?.name} • {new Date(poll.target_date).toLocaleDateString(
                        locale === 'it' ? 'it-IT' : 'en-US',
                        { weekday: 'short', day: 'numeric', month: 'short' }
                      )}
                    </div>
                  </div>
                  <div className={`badge ${poll.status === 'active' ? 'badge--positive' : 'badge--neutral'}`}>
                    {poll.status === 'active' ? t('pollsActive', locale) : t('pollsClosed', locale)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-state__emoji">{activeTab === 'active' ? '📭' : '📚'}</span>
          <p className="empty-state__text">{t('homeNoPolls', locale)}</p>
        </div>
      )}

      {/* FAB */}
      <button className="fab" onClick={() => router.push('/polls/create')} aria-label={t('pollsCreate', locale)}>
        +
      </button>
    </div>
  );
}
