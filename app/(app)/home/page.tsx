'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';
import { getXPForNextLevel, getLevelTitle } from '@/lib/gamification';
import type { Profile, Poll } from '@/lib/types';

export default function HomePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Load profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profileData) setProfile(profileData);

      // Load active polls from user's groups
      const { data: memberData } = await supabase
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memberData && memberData.length > 0) {
        const groupIds = memberData.map(m => m.group_id);
        const todayStr = new Date().toISOString().split('T')[0];

        // Process group-by-group to ensure each has a daily poll
        for (const gId of groupIds) {
          // Check if a poll already exists for today
          const { data: existingPoll } = await supabase
            .from('polls')
            .select('id')
            .eq('group_id', gId)
            .eq('target_date', todayStr)
            .limit(1);

          if (!existingPoll || existingPoll.length === 0) {
            // Retrieve group details to get owner/creator
            const { data: groupDetail } = await supabase
              .from('groups')
              .select('created_by, name')
              .eq('id', gId)
              .single();

            if (groupDetail) {
              const pollTitle = locale === 'it' 
                ? `Uscita del giorno — ${new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short' })}`
                : `Daily Outing — ${new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'short' })}`;

              // Create automatic daily poll (using upsert logic or checking again very fast)
              // To prevent double execution in StrictMode/concurrent loads, we can perform a quick SELECT check right before insert
              const { data: doubleCheck } = await supabase
                .from('polls')
                .select('id')
                .eq('group_id', gId)
                .eq('target_date', todayStr)
                .limit(1);

              if (doubleCheck && doubleCheck.length > 0) {
                continue; // Poll was created in a parallel thread, skip insertion
              }

              const { data: newPoll } = await supabase
                .from('polls')
                .insert({
                  group_id: gId,
                  title: pollTitle,
                  target_date: todayStr,
                  created_by: groupDetail.created_by || user.id,
                  expires_at: new Date(todayStr + 'T23:59:59').toISOString(),
                  status: 'active'
                })
                .select()
                .single();

              if (newPoll) {
                // Fetch default activities for the group
                const { data: defaults } = await supabase
                  .from('default_activities')
                  .select('id, emoji')
                  .eq('group_id', gId);

                if (defaults && defaults.length > 0) {
                  const optionsToInsert = defaults.map(d => ({
                    poll_id: newPoll.id,
                    activity_id: d.id,
                    custom_text: null,
                    custom_emoji: d.emoji || '📍'
                  }));
                  await supabase.from('poll_options').insert(optionsToInsert);
                }
              }
            }
          }
        }

        // Now load all active polls (including the newly created auto polls)
        const { data: pollData } = await supabase
          .from('polls')
          .select('*, groups(name, emoji)')
          .in('group_id', groupIds)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(10);

        if (pollData) setPolls(pollData as unknown as Poll[]);
      }
    } catch (err) {
      console.error('Error loading data:', err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="page page-loading">
        <div className="spinner spinner--lg" />
      </div>
    );
  }

  const xpInfo = profile ? getXPForNextLevel(profile.xp) : { current: 0, needed: 100, progress: 0 };
  const levelTitle = profile ? getLevelTitle(profile.level, locale) : '';

  return (
    <div className="page">
      {/* Welcome Header */}
      <div className="page__header">
        <div className="page__title">
          {t('homeWelcome', locale)}, {profile?.full_name || profile?.username || 'VFQ'} 👋
        </div>
        <div className="page__subtitle">{t('homeToday', locale)}</div>
      </div>

      {/* XP Card */}
      {profile && (
        <div className="glass-card" style={{ padding: 'var(--space-md)', marginBottom: 'var(--space-lg)' }}>
          <div className="flex items-center justify-between mb-md">
            <div>
              <span className="text-sm font-semibold text-accent">
                {t('profileLevel', locale)} {profile.level}
              </span>
              <span className="text-xs text-secondary" style={{ marginLeft: 'var(--space-sm)' }}>
                {levelTitle}
              </span>
            </div>
            <div className="text-xs text-secondary">
              {xpInfo.current}/{xpInfo.needed} XP
            </div>
          </div>
          <div className="xp-bar">
            <div className="xp-bar__fill" style={{ width: `${xpInfo.progress}%` }} />
          </div>
          {profile.streak_count > 0 && (
            <div className="streak streak--active mt-sm">
              <span className="streak__flame">🔥</span>
              <span>{profile.streak_count} {t('profileDays', locale)}</span>
            </div>
          )}
        </div>
      )}

      {/* Active Polls */}
      <div className="section">
        <div className="section__title">{t('homeActivePolls', locale)}</div>
        {polls.length > 0 ? (
          <div className="card-stack">
            {polls.map((poll) => (
              <div
                key={poll.id}
                className="glass-card glass-card--interactive glass-card--glow-purple"
                style={{ padding: 'var(--space-md)' }}
                onClick={() => router.push(`/polls/${poll.id}`)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-sm">
                    <span style={{ fontSize: '1.5rem' }}>
                      {(poll.groups as unknown as { emoji: string })?.emoji || '📊'}
                    </span>
                    <div>
                      <div className="font-semibold">{poll.title}</div>
                      <div className="text-xs text-secondary">
                        {(poll.groups as unknown as { name: string })?.name} • {new Date(poll.target_date).toLocaleDateString(locale === 'it' ? 'it-IT' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short' })}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs text-accent">→</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-state__emoji">📭</span>
            <p className="empty-state__text">{t('homeNoPolls', locale)}</p>
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="section">
        <div className="section__title">{t('homeQuickActions', locale)}</div>
        <div className="card-grid">
          <div
            className="glass-card glass-card--interactive quick-action"
            onClick={() => router.push('/polls/create')}
          >
            <div className="quick-action__icon">📊</div>
            <span className="quick-action__text">{t('homeCreatePoll', locale)}</span>
          </div>
          <div
            className="glass-card glass-card--interactive quick-action"
            onClick={() => router.push('/groups/join')}
          >
            <div className="quick-action__icon">🔗</div>
            <span className="quick-action__text">{t('homeJoinGroup', locale)}</span>
          </div>
          <div
            className="glass-card glass-card--interactive quick-action"
            onClick={() => router.push('/groups?create=1')}
          >
            <div className="quick-action__icon">➕</div>
            <span className="quick-action__text">{t('groupsCreate', locale)}</span>
          </div>
          <div
            className="glass-card glass-card--interactive quick-action"
            onClick={() => router.push('/profile')}
          >
            <div className="quick-action__icon">🏆</div>
            <span className="quick-action__text">{t('profileBadges', locale)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
