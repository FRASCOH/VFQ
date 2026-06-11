'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';
import { getXPForNextLevel, getLevelTitle, BADGES, getBadgeById } from '@/lib/gamification';
import type { Profile } from '@/lib/types';

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ full_name: '', bio: '', username: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({ polls_created: 0, votes_cast: 0, groups_joined: 0 });
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profileData) {
      setProfile(profileData);
      setEditForm({
        full_name: profileData.full_name || '',
        bio: profileData.bio || '',
        username: profileData.username || '',
      });
    }

    // Load stats
    const [pollsResult, votesResult, groupsResult] = await Promise.all([
      supabase.from('polls').select('*', { count: 'exact', head: true }).eq('created_by', user.id),
      supabase.from('votes').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('group_members').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
    ]);

    setStats({
      polls_created: pollsResult.count || 0,
      votes_cast: votesResult.count || 0,
      groups_joined: groupsResult.count || 0,
    });

    setLoading(false);
  }

  async function handleSave() {
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from('profiles').update({
      full_name: editForm.full_name,
      bio: editForm.bio,
      username: editForm.username,
    }).eq('id', user.id);

    setEditing(false);
    setSaving(false);
    loadProfile();
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const fileExt = file.name.split('.').pop();
    const filePath = `${user.id}/avatar.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    await supabase.from('profiles').update({ avatar_url: publicUrl }).eq('id', user.id);
    loadProfile();
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/auth/login');
    router.refresh();
  }

  if (loading) {
    return (
      <div className="page page-loading">
        <div className="spinner spinner--lg" />
      </div>
    );
  }

  if (!profile) return null;

  const xpInfo = getXPForNextLevel(profile.xp);
  const levelTitle = getLevelTitle(profile.level, locale);

  // Get badge definitions for earned badges
  const earnedBadges = (profile.badges || []).map(id => getBadgeById(id)).filter(Boolean);

  return (
    <div className="page">
      {/* Back to Home Button at the top */}
      <button className="glass-btn glass-btn--sm mb-md" onClick={() => router.push('/home')}>
        ← {locale === 'it' ? 'Torna alla Home' : 'Back to Home'}
      </button>

      {/* Profile Header */}
      <div className="profile-header" style={{ paddingTop: 0 }}>
        <div className="profile-header__avatar">
          <label htmlFor="avatar-upload" style={{ cursor: 'pointer' }}>
            <div className={`avatar avatar--xl ${profile.level >= 5 ? 'avatar--gold-border' : 'avatar--level-border'}`}>
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.username} />
              ) : (
                (profile.username?.[0] || '?').toUpperCase()
              )}
            </div>
          </label>
          <input
            id="avatar-upload"
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            style={{ display: 'none' }}
          />
        </div>

        {editing ? (
          <div className="flex flex-col gap-md" style={{ maxWidth: '300px', margin: '0 auto' }}>
            <input
              className="glass-input"
              value={editForm.username}
              onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
              placeholder={t('authUsername', locale)}
            />
            <input
              className="glass-input"
              value={editForm.full_name}
              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
              placeholder={t('authFullName', locale)}
            />
            <textarea
              className="glass-input glass-textarea"
              value={editForm.bio}
              onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
              placeholder={t('profileBio', locale)}
              maxLength={200}
            />
            <div className="flex gap-sm">
              <button className="glass-btn w-full" onClick={() => setEditing(false)}>
                {t('cancel', locale)}
              </button>
              <button className="glass-btn glass-btn--primary w-full" onClick={handleSave} disabled={saving}>
                {saving ? <span className="spinner" /> : t('save', locale)}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="profile-header__name">{profile.full_name || profile.username}</div>
            <div className="profile-header__username">@{profile.username}</div>
            <div className="profile-header__title">✨ {levelTitle}</div>
            {profile.bio && <div className="profile-header__bio">{profile.bio}</div>}
            <button className="glass-btn glass-btn--sm mt-md" onClick={() => setEditing(true)}>
              ✏️ {t('profileEdit', locale)}
            </button>
          </>
        )}
      </div>

      {/* XP & Level */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-lg)' }}>
        <div className="flex items-center justify-between mb-md">
          <div className="font-semibold text-accent">
            {t('profileLevel', locale)} {profile.level}
          </div>
          <div className="text-sm text-secondary">
            {profile.xp} {t('profileXP', locale)}
          </div>
        </div>
        <div className="xp-bar xp-bar--lg">
          <div className="xp-bar__fill" style={{ width: `${xpInfo.progress}%` }} />
        </div>
        <div className="text-xs text-secondary mt-sm text-center">
          {xpInfo.current}/{xpInfo.needed} XP → {t('profileLevel', locale)} {profile.level + 1}
        </div>
      </div>

      {/* Stats */}
      <div className="section">
        <div className="section__title">{t('profileStats', locale)}</div>
        <div className="card-grid">
          <div className="glass-card stat-card">
            <div className="stat-card__value">{stats.polls_created}</div>
            <div className="stat-card__label">📊 {locale === 'it' ? 'Sondaggi' : 'Polls'}</div>
          </div>
          <div className="glass-card stat-card">
            <div className="stat-card__value">{stats.votes_cast}</div>
            <div className="stat-card__label">🗳️ {locale === 'it' ? 'Voti' : 'Votes'}</div>
          </div>
          <div className="glass-card stat-card">
            <div className="stat-card__value">{stats.groups_joined}</div>
            <div className="stat-card__label">👥 {locale === 'it' ? 'Gruppi' : 'Groups'}</div>
          </div>
          <div className="glass-card stat-card">
            <div className="stat-card__value">
              {profile.streak_count > 0 ? (
                <span className="streak streak--active">
                  <span className="streak__flame">🔥</span> {profile.streak_count}
                </span>
              ) : (
                '0'
              )}
            </div>
            <div className="stat-card__label">{t('profileStreak', locale)}</div>
          </div>
        </div>
      </div>

      {/* Badges */}
      <div className="section">
        <div className="section__title">{t('profileBadges', locale)}</div>
        {earnedBadges.length > 0 ? (
          <div className="flex flex-col gap-sm">
            {earnedBadges.map((badge) => badge && (
              <div key={badge.id} className={`badge badge--large badge--${badge.type}`}>
                <span className="badge__emoji">{badge.emoji}</span>
                <div>
                  <div className="font-semibold">{badge.name[locale] || badge.name.it}</div>
                  <div className="text-xs" style={{ opacity: 0.8 }}>{badge.description[locale] || badge.description.it}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
            <span className="empty-state__emoji">🏅</span>
            <p className="empty-state__text">{t('profileNoBadges', locale)}</p>
          </div>
        )}

        {/* Show all available badges */}
        <details style={{ marginTop: 'var(--space-lg)' }}>
          <summary className="glass-btn glass-btn--sm w-full" style={{ cursor: 'pointer', listStyle: 'none' }}>
            🏆 {locale === 'it' ? 'Tutti i badge disponibili' : 'All available badges'}
          </summary>
          <div className="card-stack mt-md">
            {BADGES.map((badge) => {
              const isEarned = profile.badges?.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`badge badge--large badge--${badge.type}`}
                  style={{ opacity: isEarned ? 1 : 0.4 }}
                >
                  <span className="badge__emoji">{badge.emoji}</span>
                  <div style={{ flex: 1 }}>
                    <div className="font-semibold">{badge.name[locale] || badge.name.it}</div>
                    <div className="text-xs" style={{ opacity: 0.8 }}>
                      {badge.description[locale] || badge.description.it}
                    </div>
                  </div>
                  {isEarned && <span>✓</span>}
                </div>
              );
            })}
          </div>
        </details>
      </div>

      {/* Navigation and Logout Action buttons */}
      <div className="flex gap-md mt-lg" style={{ width: '100%' }}>
        <button className="glass-btn w-full" onClick={() => router.push('/home')}>
          🏠 {locale === 'it' ? 'Home' : 'Home'}
        </button>
        <button className="glass-btn glass-btn--danger w-full" onClick={handleLogout}>
          🚪 {t('authLogout', locale)}
        </button>
      </div>
    </div>
  );
}
