'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';
import type { Group, DefaultActivity } from '@/lib/types';

export default function CreatePollPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [activities, setActivities] = useState<DefaultActivity[]>([]);
  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedActivities, setSelectedActivities] = useState<string[]>([]);
  const [customOptions, setCustomOptions] = useState<{ text: string; emoji: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [step, setStep] = useState(1);
  const [publishError, setPublishError] = useState('');
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();

  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    if (selectedGroup) loadActivities();
  }, [selectedGroup]);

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

      if (groupData) setGroups(groupData);
    }
    setLoading(false);
  }

  async function loadActivities() {
    const { data } = await supabase
      .from('default_activities')
      .select('*')
      .eq('group_id', selectedGroup);
    if (data) {
      setActivities(data);
      // Pre-select all default activities
      setSelectedActivities(data.map(act => act.id));
    }
  }

  function toggleActivity(id: string) {
    setSelectedActivities(prev =>
      prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]
    );
  }

  function addCustomOption() {
    setCustomOptions(prev => [...prev, { text: '', emoji: '📍' }]);
  }

  function removeCustomOption(index: number) {
    setCustomOptions(prev => prev.filter((_, i) => i !== index));
  }

  function updateCustomOption(index: number, field: 'text' | 'emoji', value: string) {
    setCustomOptions(prev => prev.map((opt, i) => i === index ? { ...opt, [field]: value } : opt));
  }

  async function handlePublish() {
    if (!selectedGroup || (selectedActivities.length === 0 && customOptions.filter(o => o.text).length === 0)) return;
    setPublishing(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const defaultTitle = locale === 'it' ? 'Che facciamo?' : 'What are we doing?';
    const finalTitle = title.trim() || defaultTitle;

    // Create poll
    const { data: poll, error: pollError } = await supabase
      .from('polls')
      .insert({
        group_id: selectedGroup,
        title: finalTitle,
        target_date: targetDate,
        created_by: user.id,
        expires_at: new Date(targetDate + 'T23:59:59').toISOString(),
      })
      .select()
      .single();

    if (pollError || !poll) {
      console.error('POLL_CREATE_ERROR_OBJECT:', JSON.stringify(pollError, null, 2));
      
      // If daily poll already exists, let's find it and redirect the user directly to it
      const { data: existing } = await supabase
        .from('polls')
        .select('id')
        .eq('group_id', selectedGroup)
        .eq('target_date', targetDate)
        .limit(1);

      if (existing && existing.length > 0) {
        router.push(`/polls/${existing[0].id}`);
        return;
      }

      setPublishError(locale === 'it' 
        ? 'Errore durante la pubblicazione. Esiste già un sondaggio per questa data!' 
        : 'Error publishing. A poll already exists for this date!'
      );
      setPublishing(false);
      return;
    }

    // Add options from default activities
    const activityOptions = selectedActivities.map(actId => ({
      poll_id: poll.id,
      activity_id: actId,
      custom_text: null,
      custom_emoji: activities.find(a => a.id === actId)?.emoji || '📍',
    }));

    // Add custom options
    const customOpts = customOptions
      .filter(o => o.text.trim())
      .map(o => ({
        poll_id: poll.id,
        activity_id: null,
        custom_text: o.text,
        custom_emoji: o.emoji,
      }));

    const allOptions = [...activityOptions, ...customOpts];
    if (allOptions.length > 0) {
      await supabase.from('poll_options').insert(allOptions);
    }

    // Award XP
    await supabase.from('xp_events').insert({
      user_id: user.id,
      event_type: 'CREATE_POLL',
      xp_amount: 10,
      reference_id: poll.id,
    });

    setPublishing(false);
    router.push(`/polls/${poll.id}`);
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
      <button className="glass-btn glass-btn--sm mb-lg" onClick={() => router.push('/polls')}>
        ← {t('back', locale)}
      </button>

      <div className="page__header">
        <div className="page__title">{t('pollsCreate', locale)}</div>
        <div className="page__subtitle">
          {locale === 'it' ? `Passo ${step} di 3` : `Step ${step} of 3`}
        </div>
      </div>

      {/* Step 1: Select Group & Date */}
      {step === 1 && (
        <div className="flex flex-col gap-lg">
          <div className="glass-input-group">
            <label>{t('pollsSelectGroup', locale)}</label>
            <div className="card-stack">
              {groups.map((group) => (
                <div
                  key={group.id}
                  className={`glass-card glass-card--interactive ${selectedGroup === group.id ? 'glass-card--glow-purple' : ''}`}
                  style={{
                    padding: 'var(--space-md)',
                    borderColor: selectedGroup === group.id ? 'var(--accent-primary)' : undefined,
                  }}
                  onClick={() => setSelectedGroup(group.id)}
                >
                  <div className="flex items-center gap-sm">
                    <span style={{ fontSize: '1.5rem' }}>{group.emoji}</span>
                    <span className="font-semibold">{group.name}</span>
                    {selectedGroup === group.id && <span className="text-accent">✓</span>}
                  </div>
                </div>
              ))}
            </div>
            {groups.length === 0 && (
              <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
                <p className="empty-state__text">{t('groupsEmpty', locale)}</p>
              </div>
            )}
          </div>

          <div className="glass-input-group">
            <label>{t('pollsSelectDate', locale)}</label>
            <div className="date-pills">
              <button
                type="button"
                className={`date-pill ${targetDate === today ? 'date-pill--active' : ''}`}
                onClick={() => setTargetDate(today)}
              >
                {t('pollsToday', locale)}
              </button>
              <button
                type="button"
                className={`date-pill ${targetDate === tomorrow ? 'date-pill--active' : ''}`}
                onClick={() => setTargetDate(tomorrow)}
              >
                {t('pollsTomorrow', locale)}
              </button>
            </div>
            <input
              type="date"
              className="glass-input mt-sm"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              min={today}
            />
          </div>

          <button
            className="glass-btn glass-btn--primary glass-btn--full glass-btn--lg"
            disabled={!selectedGroup}
            onClick={() => setStep(2)}
          >
            {t('next', locale)} →
          </button>
        </div>
      )}

      {/* Step 2: Title & Options */}
      {step === 2 && (
        <div className="flex flex-col gap-lg">
          <div className="glass-input-group">
            <label htmlFor="poll-title">
              {locale === 'it' ? 'Titolo del sondaggio' : 'Poll title'}
            </label>
            <input
              id="poll-title"
              className="glass-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={locale === 'it' ? 'Che facciamo?' : 'What are we doing?'}
            />
          </div>

          {/* Default activities */}
          {activities.length > 0 && (
            <div>
              <div className="section__title">{t('pollsFromDefaults', locale)}</div>
              <div className="card-stack">
                {activities.map((activity) => (
                  <div
                    key={activity.id}
                    className={`poll-option ${selectedActivities.includes(activity.id) ? 'poll-option--selected' : ''}`}
                    onClick={() => toggleActivity(activity.id)}
                  >
                    <div className="poll-option__content">
                      <div className="poll-option__info">
                        <span className="poll-option__emoji">{activity.emoji}</span>
                        <div>
                          <span className="poll-option__text">{activity.name}</span>
                          {activity.location && (
                            <div className="text-xs text-secondary">📍 {activity.location}</div>
                          )}
                        </div>
                      </div>
                      {selectedActivities.includes(activity.id) && (
                        <span className="text-accent font-bold">✓</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Custom options */}
          <div>
            <div className="section__title">{t('pollsCustomOption', locale)}</div>
            <div className="card-stack">
              {customOptions.map((opt, i) => (
                <div key={i} className="flex items-center gap-sm">
                  <input
                    className="glass-input"
                    type="text"
                    value={opt.text}
                    onChange={(e) => updateCustomOption(i, 'text', e.target.value)}
                    placeholder={locale === 'it' ? 'Es: Pizza da Giovanni' : 'E.g.: Pizza at Giovanni\'s'}
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    className="glass-btn glass-btn--icon"
                    onClick={() => removeCustomOption(i)}
                    style={{ color: 'var(--accent-warning)' }}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="glass-btn glass-btn--full"
                onClick={addCustomOption}
              >
                + {t('pollsAddOption', locale)}
              </button>
            </div>
          </div>

          <div className="flex gap-sm">
            <button className="glass-btn w-full" onClick={() => setStep(1)}>
              ← {t('back', locale)}
            </button>
            <button
              className="glass-btn glass-btn--primary w-full"
              disabled={selectedActivities.length === 0 && customOptions.filter(o => o.text).length === 0}
              onClick={() => setStep(3)}
            >
              {t('next', locale)} →
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Review & Publish */}
      {step === 3 && (
        <div className="flex flex-col gap-lg">
          <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
            <h2 className="font-bold mb-md">{title.trim() || (locale === 'it' ? 'Che facciamo?' : 'What are we doing?')}</h2>
            <div className="text-sm text-secondary mb-md">
              {groups.find(g => g.id === selectedGroup)?.emoji}{' '}
              {groups.find(g => g.id === selectedGroup)?.name} •{' '}
              {new Date(targetDate).toLocaleDateString(
                locale === 'it' ? 'it-IT' : 'en-US',
                { weekday: 'long', day: 'numeric', month: 'long' }
              )}
            </div>
            <div className="section__title">{locale === 'it' ? 'Opzioni' : 'Options'} ({selectedActivities.length + customOptions.filter(o => o.text).length})</div>
            <div className="card-stack">
              {selectedActivities.map(actId => {
                const act = activities.find(a => a.id === actId);
                return act ? (
                  <div key={actId} className="activity-item">
                    <span className="activity-item__emoji">{act.emoji}</span>
                    <div className="activity-item__info">
                      <div className="activity-item__name">{act.name}</div>
                      {act.location && <div className="activity-item__location">📍 {act.location}</div>}
                    </div>
                  </div>
                ) : null;
              })}
              {customOptions.filter(o => o.text).map((opt, i) => (
                <div key={`custom-${i}`} className="activity-item">
                  <span className="activity-item__emoji">{opt.emoji}</span>
                  <div className="activity-item__info">
                    <div className="activity-item__name">{opt.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {publishError && (
            <div style={{ color: 'var(--accent-warning)', fontSize: 'var(--font-size-sm)', textAlign: 'center', marginBottom: 'var(--space-md)' }}>
              ⚠️ {publishError}
            </div>
          )}

          <div className="flex gap-sm">
            <button className="glass-btn w-full" onClick={() => setStep(2)}>
              ← {t('back', locale)}
            </button>
            <button
              className="glass-btn glass-btn--primary w-full glass-btn--lg"
              onClick={handlePublish}
              disabled={publishing}
            >
              {publishing ? <span className="spinner" /> : `🚀 ${t('pollsPublish', locale)}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
