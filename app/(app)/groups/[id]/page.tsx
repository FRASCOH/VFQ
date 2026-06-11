'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, useParams } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';
import type { Group, GroupMember, DefaultActivity } from '@/lib/types';

const CATEGORIES = [
  { value: 'bar', emoji: '🍻', labelKey: 'catBar' as const },
  { value: 'restaurant', emoji: '🍕', labelKey: 'catRestaurant' as const },
  { value: 'sport', emoji: '⚽', labelKey: 'catSport' as const },
  { value: 'cinema', emoji: '🎬', labelKey: 'catCinema' as const },
  { value: 'party', emoji: '🎉', labelKey: 'catParty' as const },
  { value: 'outdoor', emoji: '🏖️', labelKey: 'catOutdoor' as const },
  { value: 'gaming', emoji: '🎮', labelKey: 'catGaming' as const },
  { value: 'other', emoji: '📍', labelKey: 'catOther' as const },
];

export default function GroupDetailPage() {
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [activities, setActivities] = useState<DefaultActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddActivity, setShowAddActivity] = useState(false);
  const [editingActivity, setEditingActivity] = useState<DefaultActivity | null>(null);
  const [newActivity, setNewActivity] = useState({ name: '', location: '', category: 'bar', emoji: '🍻' });
  const [editActivityForm, setEditActivityForm] = useState({ name: '', location: '', category: 'bar', emoji: '🍻' });
  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editGroupForm, setEditGroupForm] = useState({ name: '', description: '', emoji: '', image_url: '' });
  const [groupUpdating, setGroupUpdating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [userId, setUserId] = useState('');
  const params = useParams();
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();
  const groupId = params.id as string;

  useEffect(() => {
    loadGroupData();
  }, [groupId]);

  async function loadGroupData() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data: groupData } = await supabase
      .from('groups')
      .select('*')
      .eq('id', groupId)
      .single();

    if (groupData) {
      setGroup(groupData);
      setEditGroupForm({
        name: groupData.name || '',
        description: groupData.description || '',
        emoji: groupData.emoji || '👥',
        image_url: groupData.image_url || '',
      });
    }

    const { data: memberData } = await supabase
      .from('group_members')
      .select('*, profiles(id, username, full_name, avatar_url, level)')
      .eq('group_id', groupId)
      .order('joined_at');

    if (memberData) setMembers(memberData as unknown as GroupMember[]);

    const { data: activityData } = await supabase
      .from('default_activities')
      .select('*')
      .eq('group_id', groupId)
      .order('name');

    if (activityData) setActivities(activityData);

    setLoading(false);
  }

  async function handleAddActivity(e: React.FormEvent) {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const cat = CATEGORIES.find(c => c.value === newActivity.category);
    await supabase.from('default_activities').insert({
      group_id: groupId,
      name: newActivity.name,
      location: newActivity.location || null,
      category: newActivity.category,
      emoji: cat?.emoji || '📍',
      created_by: user.id,
    });

    setShowAddActivity(false);
    setNewActivity({ name: '', location: '', category: 'bar', emoji: '🍻' });
    loadGroupData();
  }

  async function handleDeleteActivity(activityId: string) {
    await supabase.from('default_activities').delete().eq('id', activityId);
    loadGroupData();
  }

  function startEditActivity(activity: DefaultActivity) {
    setEditingActivity(activity);
    setEditActivityForm({
      name: activity.name,
      location: activity.location || '',
      category: activity.category,
      emoji: activity.emoji,
    });
  }

  async function handleUpdateActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!editingActivity) return;

    const cat = CATEGORIES.find(c => c.value === editActivityForm.category);
    await supabase
      .from('default_activities')
      .update({
        name: editActivityForm.name,
        location: editActivityForm.location || null,
        category: editActivityForm.category,
        emoji: cat?.emoji || '📍',
      })
      .eq('id', editingActivity.id);

    setEditingActivity(null);
    loadGroupData();
  }

  async function handleUpdateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!group) return;
    setGroupUpdating(true);

    await supabase
      .from('groups')
      .update({
        name: editGroupForm.name,
        description: editGroupForm.description,
        emoji: editGroupForm.emoji,
      })
      .eq('id', groupId);

    setShowEditGroup(false);
    setGroupUpdating(false);
    loadGroupData();
  }

  async function handleGroupImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !group) return;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const fileExt = file.name.split('.').pop();
    const filePath = `${user.id}/group_${group.id}_cover.${fileExt}`;

    // Upload to avatars bucket (or create a groups bucket if we want, we will use the existing avatars bucket as public storage)
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      console.error('Group Image upload error:', uploadError);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    await supabase
      .from('groups')
      .update({ image_url: publicUrl })
      .eq('id', group.id);

    setEditGroupForm(prev => ({ ...prev, image_url: publicUrl }));
    loadGroupData();
  }

  async function handleCopyCode() {
    if (group?.invite_code) {
      await navigator.clipboard.writeText(group.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleLeaveGroup() {
    if (!confirm(t('groupsLeave', locale) + '?')) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', user.id);
    router.push('/groups');
  }

  if (loading) {
    return (
      <div className="page page-loading">
        <div className="spinner spinner--lg" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="page">
        <div className="empty-state">
          <span className="empty-state__emoji">❌</span>
          <p className="empty-state__text">{t('noResults', locale)}</p>
        </div>
      </div>
    );
  }

  const isOwner = group.created_by === userId;

  return (
    <div className="page">
      {/* Header */}
      <button className="glass-btn glass-btn--sm mb-lg" onClick={() => router.push('/groups')}>
        ← {t('back', locale)}
      </button>

      <div 
        className="glass-card" 
        style={{ 
          padding: 'var(--space-xl)', 
          textAlign: 'center', 
          marginBottom: 'var(--space-lg)',
          backgroundImage: group.image_url ? `linear-gradient(rgba(10, 10, 26, 0.75), rgba(10, 10, 26, 0.9)), url(${group.image_url})` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          position: 'relative'
        }}
      >
        {isOwner && (
          <div style={{ position: 'absolute', top: '12px', right: '12px', display: 'flex', gap: '8px' }}>
            <label htmlFor="group-image-upload" className="glass-btn glass-btn--sm" style={{ cursor: 'pointer', padding: '6px 10px' }}>
              🖼️
            </label>
            <input
              id="group-image-upload"
              type="file"
              accept="image/*"
              onChange={handleGroupImageUpload}
              style={{ display: 'none' }}
            />
            <button className="glass-btn glass-btn--sm" onClick={() => setShowEditGroup(true)} style={{ padding: '6px 10px' }}>
              ✏️
            </button>
          </div>
        )}
        <div style={{ fontSize: '3rem', marginBottom: 'var(--space-sm)' }}>{group.emoji}</div>
        <h1 className="page__title">{group.name}</h1>
        {group.description && <p className="text-sm text-secondary mt-sm">{group.description}</p>}
      </div>

      {/* Invite Code */}
      <div className="glass-card invite-code glass-card--glow-purple" style={{ marginBottom: 'var(--space-lg)' }}>
        <div className="text-xs text-secondary">{t('groupsInviteCode', locale)}</div>
        <div className="invite-code__code">{group.invite_code}</div>
        <button className="glass-btn glass-btn--primary glass-btn--sm" onClick={handleCopyCode}>
          {copied ? '✓ ' + t('groupsCopied', locale) : '📋 ' + t('share', locale)}
        </button>
      </div>

      {/* Members */}
      <div className="section">
        <div className="section__title">{t('groupsMembers', locale)} ({members.length})</div>
        <div className="card-stack">
          {members.map((member) => {
            const profile = member.profiles as unknown as { id: string; username: string; full_name: string; avatar_url: string; level: number };
            return (
              <div key={member.id} className="flex items-center gap-md" style={{ padding: 'var(--space-sm) 0' }}>
                <div className="avatar avatar--sm">
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt={profile.username} />
                  ) : (
                    (profile?.username?.[0] || '?').toUpperCase()
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="font-semibold text-sm">{profile?.full_name || profile?.username}</div>
                  <div className="text-xs text-secondary">@{profile?.username}</div>
                </div>
                {member.role === 'owner' && (
                  <span className="badge badge--neutral">
                    <span className="badge__emoji">👑</span>
                    Owner
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Default Activities */}
      <div className="section">
        <div className="flex items-center justify-between mb-md">
          <div className="section__title" style={{ margin: 0 }}>{t('groupsActivities', locale)}</div>
          <button className="glass-btn glass-btn--sm glass-btn--primary" onClick={() => setShowAddActivity(true)}>
            + {t('groupsAddActivity', locale)}
          </button>
        </div>
        {activities.length > 0 ? (
          <div className="card-stack">
            {activities.map((activity) => (
              <div key={activity.id} className="activity-item">
                <span className="activity-item__emoji">{activity.emoji}</span>
                <div className="activity-item__info">
                  {activity.location ? (
                    <a
                      href={
                        typeof window !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent)
                          ? `maps://?q=${encodeURIComponent(activity.location)}`
                          : `https://maps.google.com/?q=${encodeURIComponent(activity.location)}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="activity-item__name hover:underline"
                      style={{ color: 'var(--text-primary)', textDecoration: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      {activity.name} <span style={{ fontSize: '0.75em', opacity: 0.6 }}>↗</span>
                    </a>
                  ) : (
                    <div className="activity-item__name">{activity.name}</div>
                  )}
                </div>
                {(activity.created_by === userId || isOwner) && (
                  <div className="activity-item__actions" style={{ display: 'flex', gap: '8px' }}>
                    <button
                      className="glass-btn glass-btn--sm"
                      onClick={(e) => { e.stopPropagation(); startEditActivity(activity); }}
                      style={{ color: 'var(--accent-blue)' }}
                    >
                      ✏️
                    </button>
                    <button
                      className="glass-btn glass-btn--sm"
                      onClick={(e) => { e.stopPropagation(); handleDeleteActivity(activity.id); }}
                      style={{ color: 'var(--accent-warning)' }}
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
            <p className="empty-state__text">{t('noResults', locale)}</p>
          </div>
        )}
      </div>

      {/* Leave Group */}
      {!isOwner && (
        <button className="glass-btn glass-btn--danger glass-btn--full mt-lg" onClick={handleLeaveGroup}>
          {t('groupsLeave', locale)}
        </button>
      )}

      {/* Add Activity Modal */}
      {showAddActivity && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowAddActivity(false); }}>
          <div className="modal-sheet">
            <div className="modal-sheet__handle" />
            <div className="modal-sheet__title">{t('groupsAddActivity', locale)}</div>
            <form onSubmit={handleAddActivity} className="flex flex-col gap-md">
              <div className="glass-input-group">
                <label>{t('groupsActivityCategory', locale)}</label>
                <div className="date-pills">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      className={`date-pill ${newActivity.category === cat.value ? 'date-pill--active' : ''}`}
                      onClick={() => setNewActivity({ ...newActivity, category: cat.value, emoji: cat.emoji })}
                    >
                      {cat.emoji} {t(cat.labelKey, locale)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="glass-input-group">
                <label htmlFor="activity-name">{t('groupsActivityName', locale)}</label>
                <input
                  id="activity-name"
                  className="glass-input"
                  type="text"
                  value={newActivity.name}
                  onChange={(e) => setNewActivity({ ...newActivity, name: e.target.value })}
                  required
                  placeholder="Bar da Mario"
                />
              </div>
              <div className="glass-input-group">
                <label htmlFor="activity-location">{t('groupsActivityLocation', locale)}</label>
                <input
                  id="activity-location"
                  className="glass-input"
                  type="text"
                  value={newActivity.location}
                  onChange={(e) => setNewActivity({ ...newActivity, location: e.target.value })}
                  placeholder="Via Roma 1, Milano"
                />
              </div>
              <div className="flex gap-sm">
                <button type="button" className="glass-btn w-full" onClick={() => setShowAddActivity(false)}>
                  {t('cancel', locale)}
                </button>
                <button type="submit" className="glass-btn glass-btn--primary w-full">
                  {t('save', locale)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {editingActivity && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setEditingActivity(null); }}>
          <div className="modal-sheet">
            <div className="modal-sheet__handle" />
            <div className="modal-sheet__title">{locale === 'it' ? 'Modifica attività' : 'Edit activity'}</div>
            <form onSubmit={handleUpdateActivity} className="flex flex-col gap-md">
              <div className="glass-input-group">
                <label>{t('groupsActivityCategory', locale)}</label>
                <div className="date-pills">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      className={`date-pill ${editActivityForm.category === cat.value ? 'date-pill--active' : ''}`}
                      onClick={() => setEditActivityForm({ ...editActivityForm, category: cat.value, emoji: cat.emoji })}
                    >
                      {cat.emoji} {t(cat.labelKey, locale)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="glass-input-group">
                <label htmlFor="edit-activity-name">{t('groupsActivityName', locale)}</label>
                <input
                  id="edit-activity-name"
                  className="glass-input"
                  type="text"
                  value={editActivityForm.name}
                  onChange={(e) => setEditActivityForm({ ...editActivityForm, name: e.target.value })}
                  required
                  placeholder="Bar da Mario"
                />
              </div>
              <div className="glass-input-group">
                <label htmlFor="edit-activity-location">{t('groupsActivityLocation', locale)}</label>
                <input
                  id="edit-activity-location"
                  className="glass-input"
                  type="text"
                  value={editActivityForm.location}
                  onChange={(e) => setEditActivityForm({ ...editActivityForm, location: e.target.value })}
                  placeholder="Via Roma 1, Milano"
                />
              </div>
              <div className="flex gap-sm">
                <button type="button" className="glass-btn w-full" onClick={() => setEditingActivity(null)}>
                  {t('cancel', locale)}
                </button>
                <button type="submit" className="glass-btn glass-btn--primary w-full">
                  {t('save', locale)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showEditGroup && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowEditGroup(false); }}>
          <div className="modal-sheet">
            <div className="modal-sheet__handle" />
            <div className="modal-sheet__title">{locale === 'it' ? 'Modifica gruppo' : 'Edit group'}</div>
            <form onSubmit={handleUpdateGroup} className="flex flex-col gap-md">
              <div className="glass-input-group">
                <label>{t('groupsEmoji', locale)}</label>
                <input
                  className="glass-input"
                  type="text"
                  value={editGroupForm.emoji}
                  onChange={(e) => setEditGroupForm({ ...editGroupForm, emoji: e.target.value })}
                  placeholder="👥"
                  maxLength={2}
                  style={{ fontSize: '2rem', textAlign: 'center', width: '80px', margin: '0 auto' }}
                  required
                />
              </div>
              <div className="glass-input-group">
                <label htmlFor="edit-group-name">{t('groupsName', locale)}</label>
                <input
                  id="edit-group-name"
                  className="glass-input"
                  type="text"
                  value={editGroupForm.name}
                  onChange={(e) => setEditGroupForm({ ...editGroupForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="glass-input-group">
                <label htmlFor="edit-group-desc">{t('groupsDescription', locale)}</label>
                <textarea
                  id="edit-group-desc"
                  className="glass-input glass-textarea"
                  value={editGroupForm.description}
                  onChange={(e) => setEditGroupForm({ ...editGroupForm, description: e.target.value })}
                  maxLength={150}
                />
              </div>
              <div className="flex gap-sm">
                <button type="button" className="glass-btn w-full" onClick={() => setShowEditGroup(false)}>
                  {t('cancel', locale)}
                </button>
                <button type="submit" className="glass-btn glass-btn--primary w-full" disabled={groupUpdating}>
                  {groupUpdating ? <span className="spinner" /> : t('save', locale)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
