'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';
import type { Group } from '@/lib/types';

const GROUP_EMOJIS = ['👥', '🎉', '🍕', '⚽', '🎮', '🎬', '🍻', '🏖️', '🎵', '🚀', '🌙', '🔥'];

export default function GroupsPage() {
  const [groups, setGroups] = useState<(Group & { member_count: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newGroup, setNewGroup] = useState({ name: '', description: '', emoji: '👥' });
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();

  useEffect(() => {
    // Check URL for create param
    if (typeof window !== 'undefined' && window.location.search.includes('create=1')) {
      setShowCreate(true);
    }
    loadGroups();
  }, []);

  async function loadGroups() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: memberData } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', user.id);

    if (memberData && memberData.length > 0) {
      const groupIds = memberData.map(m => m.group_id);
      const { data: groupData } = await supabase
        .from('groups')
        .select('*')
        .in('id', groupIds);

      if (groupData) {
        // Count members for each group
        const groupsWithCount = await Promise.all(
          groupData.map(async (g) => {
            const { count } = await supabase
              .from('group_members')
              .select('*', { count: 'exact', head: true })
              .eq('group_id', g.id);
            return { ...g, member_count: count || 0 };
          })
        );
        setGroups(groupsWithCount);
      }
    }
    setLoading(false);
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();

    const { data: group, error } = await supabase
      .from('groups')
      .insert({
        name: newGroup.name,
        description: newGroup.description,
        emoji: newGroup.emoji,
        created_by: user.id,
        invite_code: inviteCode,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating group:', error);
      setCreating(false);
      return;
    }

    // Add creator as owner
    await supabase.from('group_members').insert({
      group_id: group.id,
      user_id: user.id,
      role: 'owner',
    });

    // Award XP
    await supabase.from('xp_events').insert({
      user_id: user.id,
      event_type: 'CREATE_GROUP',
      xp_amount: 15,
      reference_id: group.id,
    });
    await supabase.from('profiles').update({ xp: (await supabase.from('profiles').select('xp').eq('id', user.id).single()).data?.xp + 15 }).eq('id', user.id);

    setShowCreate(false);
    setNewGroup({ name: '', description: '', emoji: '👥' });
    setCreating(false);
    loadGroups();
  }

  if (loading) {
    return (
      <div className="page page-loading">
        <div className="spinner spinner--lg" />
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page__header">
        <div className="page__title">{t('groupsTitle', locale)}</div>
      </div>

      {groups.length > 0 ? (
        <div className="card-stack">
          {groups.map((group) => (
            <div
              key={group.id}
              className="glass-card glass-card--interactive glass-card--glow-purple group-card"
              onClick={() => router.push(`/groups/${group.id}`)}
            >
              <div className="group-card__header">
                <div className="group-card__emoji">{group.emoji}</div>
                <div>
                  <div className="group-card__name">{group.name}</div>
                  <div className="group-card__meta">
                    <span>{group.member_count} {t('groupsMembers', locale)}</span>
                  </div>
                </div>
              </div>
              {group.description && (
                <div className="text-sm text-secondary">{group.description}</div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-state__emoji">👥</span>
          <p className="empty-state__text">{t('groupsEmpty', locale)}</p>
          <button
            className="glass-btn glass-btn--primary"
            onClick={() => setShowCreate(true)}
          >
            {t('groupsCreate', locale)}
          </button>
        </div>
      )}

      {/* FAB */}
      <button className="fab" onClick={() => setShowCreate(true)} aria-label={t('groupsCreate', locale)}>
        +
      </button>

      {/* Create Group Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowCreate(false); }}>
          <div className="modal-sheet">
            <div className="modal-sheet__handle" />
            <div className="modal-sheet__title">{t('groupsCreate', locale)}</div>
            <form onSubmit={handleCreateGroup} className="flex flex-col gap-md">
              <div className="glass-input-group">
                <label>{t('groupsEmoji', locale)}</label>
                <div className="emoji-grid">
                  {GROUP_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className={`emoji-grid__item ${newGroup.emoji === emoji ? 'emoji-grid__item--selected' : ''}`}
                      onClick={() => setNewGroup({ ...newGroup, emoji })}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
              <div className="glass-input-group">
                <label htmlFor="group-name">{t('groupsName', locale)}</label>
                <input
                  id="group-name"
                  className="glass-input"
                  type="text"
                  value={newGroup.name}
                  onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })}
                  required
                  maxLength={50}
                  placeholder="I ragazzi del bar"
                />
              </div>
              <div className="glass-input-group">
                <label htmlFor="group-desc">{t('groupsDescription', locale)}</label>
                <textarea
                  id="group-desc"
                  className="glass-input glass-textarea"
                  value={newGroup.description}
                  onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })}
                  maxLength={200}
                  placeholder="Il nostro gruppo per le uscite del weekend"
                />
              </div>
              <div className="flex gap-sm">
                <button type="button" className="glass-btn w-full" onClick={() => setShowCreate(false)}>
                  {t('cancel', locale)}
                </button>
                <button type="submit" className="glass-btn glass-btn--primary w-full" disabled={creating}>
                  {creating ? <span className="spinner" /> : t('groupsCreate', locale)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
