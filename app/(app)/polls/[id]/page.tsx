'use client';

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter, useParams } from 'next/navigation';
import { t, getLocale } from '@/lib/i18n';
import Map from '@/app/components/Map';
import type { Poll, PollOption, Vote } from '@/lib/types';

export default function PollDetailPage() {
  const [poll, setPoll] = useState<Poll | null>(null);
  const [options, setOptions] = useState<(PollOption & { vote_count: number; voters: { username: string; avatar_url: string | null; weight: number }[] })[]>([]);
  const [myVotes, setMyVotes] = useState<Record<string, number>>({});
  const [justiceName, setJusticeName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);
  const [userId, setUserId] = useState('');
  const [totalVotes, setTotalVotes] = useState(0);
  const [customOptionText, setCustomOptionText] = useState('');
  const [addingOption, setAddingOption] = useState(false);
  const params = useParams();
  const router = useRouter();
  const locale = getLocale();
  const supabase = createClient();
  const pollId = params.id as string;

  const loadPollData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    // Load poll with group info
    const { data: pollData } = await supabase
      .from('polls')
      .select('*, groups(name, emoji), creator:profiles!polls_created_by_fkey(username)')
      .eq('id', pollId)
      .single();

    if (pollData) {
      const typedPoll = pollData as unknown as Poll;
      setPoll(typedPoll);

      // Fetch group members to determine the Goddess of Justice
      const { data: members } = await supabase
        .from('group_members')
        .select('user_id, profiles(username)')
        .eq('group_id', pollData.group_id);

      let updatedJusticeUserId = pollData.justice_user_id;

      if (!pollData.justice_user_id && members && members.length > 0) {
        // Deterministic pseudo-random selection using the poll's ID
        let hash = 0;
        for (let i = 0; i < pollId.length; i++) {
          hash = pollId.charCodeAt(i) + ((hash << 5) - hash);
        }
        const index = Math.abs(hash) % members.length;
        updatedJusticeUserId = members[index].user_id;

        // Save it to the DB
        await supabase
          .from('polls')
          .update({ justice_user_id: updatedJusticeUserId })
          .eq('id', pollId);

        typedPoll.justice_user_id = updatedJusticeUserId;
        setPoll({ ...typedPoll });
      }

      if (members && updatedJusticeUserId) {
        const justiceMember = members.find(m => m.user_id === updatedJusticeUserId);
        setJusticeName((justiceMember?.profiles as unknown as { username: string })?.username || '');
      }
    }

    // Load options with votes (including weight and voter profile info)
    const { data: optionData } = await supabase
      .from('poll_options')
      .select('*, default_activities(name, emoji, location), votes(id, user_id, weight, profiles(username, avatar_url))')
      .eq('poll_id', pollId);

    if (optionData) {
      const processedOptions = optionData.map((opt) => {
        const votes = (opt.votes || []) as unknown as (Vote & { profiles: { username: string; avatar_url: string | null } })[];
        return {
          ...opt,
          vote_count: votes.reduce((sum, v) => sum + (v.weight || 1), 0),
          voters: votes.map(v => ({
            username: v.profiles?.username || '',
            avatar_url: v.profiles?.avatar_url || null,
            weight: v.weight || 1
          })),
        };
      });
      setOptions(processedOptions as typeof options);
      setTotalVotes(processedOptions.reduce((sum, o) => sum + o.vote_count, 0));

      // Build a map of user's votes: { optionId: weight }
      const userVotesMap: Record<string, number> = {};
      optionData.forEach((opt) => {
        const userVoteRow = (opt.votes as unknown as Vote[])?.find(v => v.user_id === user.id);
        if (userVoteRow) {
          userVotesMap[opt.id] = userVoteRow.weight || 1;
        }
      });
      setMyVotes(userVotesMap);
    }

    setLoading(false);
  }, [pollId]);

  useEffect(() => {
    loadPollData();

    // Subscribe to realtime votes
    const channel = supabase
      .channel(`poll-${pollId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'votes', filter: `poll_id=eq.${pollId}` },
        () => {
          loadPollData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [pollId, loadPollData]);

  async function handleVote(optionId: string, forceWeight?: number) {
    if (poll?.status !== 'active' || voting) return;
    setVoting(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setVoting(false);
      return;
    }

    const currentWeight = myVotes[optionId];

    if (forceWeight === 2) {
      // Goddess of Justice clicked "x2"
      if (currentWeight === 2) {
        // Toggle x2 off: demote to standard vote (weight = 1)
        await supabase
          .from('votes')
          .update({ weight: 1 })
          .eq('option_id', optionId)
          .eq('user_id', user.id);
      } else {
        // Demote any other x2 votes they have on this poll to weight = 1
        const otherOptionIdWithWeight2 = Object.keys(myVotes).find(
          id => id !== optionId && myVotes[id] === 2
        );
        if (otherOptionIdWithWeight2) {
          await supabase
            .from('votes')
            .update({ weight: 1 })
            .eq('option_id', otherOptionIdWithWeight2)
            .eq('user_id', user.id);
        }

        if (currentWeight === 1) {
          // Update standard vote to weight = 2
          await supabase
            .from('votes')
            .update({ weight: 2 })
            .eq('option_id', optionId)
            .eq('user_id', user.id);
        } else {
          // Insert new vote with weight = 2
          await supabase.from('votes').insert({
            poll_id: pollId,
            option_id: optionId,
            user_id: user.id,
            weight: 2
          });
        }
      }
    } else {
      // Standard vote toggle (weight = 1)
      if (currentWeight !== undefined) {
        // Delete vote
        await supabase
          .from('votes')
          .delete()
          .eq('option_id', optionId)
          .eq('user_id', user.id);
      } else {
        // Insert new vote with weight = 1
        await supabase.from('votes').insert({
          poll_id: pollId,
          option_id: optionId,
          user_id: user.id,
          weight: 1
        });

        // XP logic
        const hadNoVotes = Object.keys(myVotes).length === 0;
        if (hadNoVotes) {
          await supabase.from('xp_events').insert({
            user_id: user.id,
            event_type: 'VOTE',
            xp_amount: 5,
            reference_id: pollId,
          });
        }
      }
    }

    setVoting(false);
    loadPollData();
  }

  async function handleAddCustomOption(e: React.FormEvent) {
    e.preventDefault();
    if (!customOptionText.trim() || addingOption) return;
    setAddingOption(true);

    const { error } = await supabase.from('poll_options').insert({
      poll_id: pollId,
      custom_text: customOptionText.trim(),
      custom_emoji: '📍',
    });

    if (!error) {
      setCustomOptionText('');
      loadPollData();
    }
    setAddingOption(false);
  }

  async function handleClosePoll() {
    if (!confirm(t('pollsClose', locale) + '?')) return;
    await supabase.from('polls').update({ status: 'closed' }).eq('id', pollId);
    loadPollData();
  }

  async function handleDeletePoll() {
    if (!confirm(locale === 'it' ? 'Vuoi davvero eliminare questo sondaggio per sempre?' : 'Do you really want to delete this poll forever?')) return;
    const { error } = await supabase.from('polls').delete().eq('id', pollId);
    if (!error) {
      router.push('/polls');
    }
  }

  if (loading) {
    return (
      <div className="page page-loading">
        <div className="spinner spinner--lg" />
      </div>
    );
  }

  if (!poll) {
    return (
      <div className="page">
        <div className="empty-state">
          <span className="empty-state__emoji">❌</span>
          <p className="empty-state__text">{t('noResults', locale)}</p>
        </div>
      </div>
    );
  }

  const groupInfo = poll.groups as unknown as { name: string; emoji: string };
  const isCreator = poll.created_by === userId;

  return (
    <div className="page">
      <button className="glass-btn glass-btn--sm mb-lg" onClick={() => router.push('/polls')}>
        ← {t('back', locale)}
      </button>

      {/* Poll Header */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-lg)' }}>
        <div className="flex items-center gap-sm mb-md">
          <span style={{ fontSize: '1.5rem' }}>{groupInfo?.emoji || '📊'}</span>
          <div className="text-sm text-secondary">{groupInfo?.name}</div>
          <div className={`badge ${poll.status === 'active' ? 'badge--positive' : 'badge--neutral'}`} style={{ marginLeft: 'auto' }}>
            {poll.status === 'active' ? '🟢 ' + t('pollsActive', locale) : '🔴 ' + t('pollsClosed', locale)}
          </div>
        </div>
        <h1 style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700 }}>{poll.title}</h1>
        <div className="text-sm text-secondary mt-sm">
          📅 {new Date(poll.target_date).toLocaleDateString(
            locale === 'it' ? 'it-IT' : 'en-US',
            { weekday: 'long', day: 'numeric', month: 'long' }
          )}
        </div>
        <div className="flex items-center gap-xs mt-sm text-xs" style={{ color: 'var(--accent-gold)' }}>
          ⚖️ {locale === 'it' ? 'Dea della Giustizia del giorno:' : 'Goddess of Justice of the day:'} <strong>@{justiceName || '...'}</strong>
        </div>
        <div className="text-xs text-secondary mt-sm">
          {totalVotes} {t('pollsTotalVotes', locale)}
        </div>
      </div>

      {/* Options */}
      <div className="section">
        <div className="card-stack">
          {options
            .sort((a, b) => b.vote_count - a.vote_count)
            .map((option) => {
              const activityInfo = option.default_activities as unknown as { name: string; emoji: string; location: string } | null;
              const displayName = activityInfo?.name || option.custom_text || '';
              const displayEmoji = activityInfo?.emoji || option.custom_emoji || '📍';
              const percent = totalVotes > 0 ? Math.round((option.vote_count / totalVotes) * 100) : 0;
              const hasVotedOption = myVotes[option.id] !== undefined;
              const isWeight2 = myVotes[option.id] === 2;

              return (
                <div
                  key={option.id}
                  className={`poll-option ${hasVotedOption ? 'poll-option--selected' : ''}`}
                  style={{ 
                    '--vote-percent': `${percent}%`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-sm)'
                  } as React.CSSProperties}
                >
                  <div className="poll-option__content" style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 'var(--space-sm)', position: 'relative', zIndex: 1 }}>
                    {/* Top Row: Emoji, Name, Votes/Percentage */}
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-sm">
                        <span className="poll-option__emoji" style={{ fontSize: '1.6rem' }}>{displayEmoji}</span>
                        <span className="poll-option__text" style={{ fontWeight: 600, fontSize: 'var(--font-size-md)' }}>{displayName}</span>
                      </div>
                      <div className="flex items-center gap-md">
                        <span className="poll-option__percent" style={{ fontWeight: 800 }}>{percent}%</span>
                        <span className="poll-option__votes" style={{ minWidth: '40px', textAlign: 'right' }}>{option.vote_count} {option.vote_count === 1 ? (locale === 'it' ? 'voto' : 'vote') : (locale === 'it' ? 'voti' : 'votes')}</span>
                      </div>
                    </div>

                    {/* Bottom Row: Action buttons & Voter Avatars */}
                    <div className="flex items-center justify-between w-full mt-xs" style={{ gap: 'var(--space-md)' }}>
                      <div className="flex gap-sm">
                        {activityInfo?.location && (
                          <a
                            href={
                              typeof window !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent)
                                ? `maps://?q=${encodeURIComponent(activityInfo.location)}`
                                : `https://maps.google.com/?q=${encodeURIComponent(activityInfo.location)}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            className="glass-btn glass-btn--sm"
                            style={{ textDecoration: 'none', padding: '6px 12px', fontSize: 'var(--font-size-xs)' }}
                          >
                            📍 {locale === 'it' ? 'Mappa' : 'Map'}
                          </a>
                        )}

                        {poll.status === 'active' && (
                          <div className="flex gap-sm">
                            <button
                              className={`glass-btn glass-btn--sm ${hasVotedOption ? 'glass-btn--danger' : 'glass-btn--primary'}`}
                              onClick={() => handleVote(option.id)}
                              style={{ padding: '6px 12px', fontSize: 'var(--font-size-xs)' }}
                            >
                              {hasVotedOption 
                                ? (locale === 'it' ? 'Rimuovi voto' : 'Remove vote') 
                                : (locale === 'it' ? 'Vota' : 'Vote')
                              }
                            </button>

                            {poll.justice_user_id === userId && (
                              <button
                                className="glass-btn glass-btn--sm"
                                onClick={() => handleVote(option.id, 2)}
                                style={{ 
                                  padding: '6px 12px', 
                                  fontSize: 'var(--font-size-xs)',
                                  borderColor: isWeight2 ? 'var(--accent-gold)' : 'rgba(255, 255, 255, 0.12)',
                                  color: isWeight2 ? '#0a0a1a' : 'var(--accent-gold)',
                                  background: isWeight2 ? 'var(--accent-gold)' : 'rgba(255, 215, 0, 0.12)'
                                }}
                              >
                                ⚡ x2
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Voter avatars */}
                      {option.voters.length > 0 && (
                        <div className="flex items-center">
                          <div className="avatar-stack">
                            {option.voters.slice(0, 4).map((voter, i) => (
                              <div key={i} className="avatar avatar--sm" style={{ 
                                border: voter.weight === 2 ? '2px solid var(--accent-gold)' : '2px solid var(--bg-secondary)',
                                position: 'relative'
                              }}>
                                {voter.avatar_url ? (
                                  <img src={voter.avatar_url} alt={voter.username} />
                                ) : (
                                  voter.username[0]?.toUpperCase() || '?'
                                )}
                                {voter.weight === 2 && (
                                  <span style={{ 
                                    position: 'absolute', 
                                    bottom: '-4px', 
                                    right: '-4px', 
                                    fontSize: '0.65rem', 
                                    background: 'var(--accent-gold)', 
                                    color: '#0a0a1a', 
                                    borderRadius: '50%', 
                                    width: '12px', 
                                    height: '12px', 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'center',
                                    fontWeight: 'bold'
                                  }}>2</span>
                                )}
                              </div>
                            ))}
                            {option.voters.length > 4 && (
                              <div className="avatar-stack__more" style={{ border: '2px solid var(--bg-secondary)' }}>
                                +{option.voters.length - 4}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>

        {/* Add custom option inline form */}
        {poll.status === 'active' && (
          <form onSubmit={handleAddCustomOption} className="flex gap-sm mt-lg">
            <input
              type="text"
              className="glass-input"
              value={customOptionText}
              onChange={(e) => setCustomOptionText(e.target.value)}
              placeholder={locale === 'it' ? 'Aggiungi un\'altra proposta...' : 'Add another proposal...'}
              required
            />
            <button type="submit" className="glass-btn glass-btn--primary" disabled={addingOption}>
              {addingOption ? <span className="spinner" /> : '+'}
            </button>
          </form>
        )}
      </div>

      {/* Actions */}
      {isCreator && (
        <div className="flex gap-md mt-lg" style={{ width: '100%' }}>
          {poll.status === 'active' && (
            <button className="glass-btn w-full" onClick={handleClosePoll}>
              🔒 {t('pollsClose', locale)}
            </button>
          )}
          <button className="glass-btn glass-btn--danger w-full" onClick={handleDeletePoll}>
            🗑️ {locale === 'it' ? 'Elimina' : 'Delete'}
          </button>
        </div>
      )}

      {Object.keys(myVotes).length > 0 && poll.status === 'active' && (
        <div className="text-center text-xs text-secondary mt-md">
          {locale === 'it' ? 'Puoi votare più proposte o rimuovere il voto cliccando di nuovo' : 'You can vote for multiple proposals or remove votes by clicking again'}
        </div>
      )}
    </div>
  );
}
