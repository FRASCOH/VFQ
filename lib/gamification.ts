import { BadgeDefinition } from './types';

// XP thresholds per level
export function getLevel(xp: number): number {
  // Each level requires progressively more XP
  // Level 1: 0, Level 2: 100, Level 3: 250, Level 4: 450, etc.
  let level = 1;
  let threshold = 100;
  let remaining = xp;
  while (remaining >= threshold) {
    remaining -= threshold;
    level++;
    threshold = Math.floor(threshold * 1.5);
  }
  return level;
}

export function getXPForNextLevel(xp: number): { current: number; needed: number; progress: number } {
  let threshold = 100;
  let consumed = 0;
  let level = 1;
  while (xp - consumed >= threshold) {
    consumed += threshold;
    level++;
    threshold = Math.floor(threshold * 1.5);
  }
  const current = xp - consumed;
  return {
    current,
    needed: threshold,
    progress: Math.min((current / threshold) * 100, 100),
  };
}

export function getLevelTitle(level: number, locale: 'it' | 'en' = 'it'): string {
  const titles: Record<string, string[]> = {
    it: [
      'Novellino', 'Esploratore', 'Avventuriero', 'Veterano', 'Leggenda',
      'Mito Vivente', 'Dio delle Uscite', 'Imperatore Social', 'Re della Notte', 'Divinità VFQ'
    ],
    en: [
      'Newbie', 'Explorer', 'Adventurer', 'Veteran', 'Legend',
      'Living Myth', 'Outing God', 'Social Emperor', 'Night King', 'VFQ Deity'
    ]
  };
  const idx = Math.min(Math.floor((level - 1) / 2), titles[locale].length - 1);
  return titles[locale][idx];
}

// XP values for actions
export const XP_VALUES = {
  CREATE_POLL: 10,
  VOTE: 5,
  CREATE_GROUP: 15,
  JOIN_GROUP: 5,
  STREAK_7: 50,
  STREAK_30: 200,
  FIRST_OUTING: 20,
  DAILY_LOGIN: 2,
} as const;

// Badge definitions with fun positive and negative badges
export const BADGES: BadgeDefinition[] = [
  // Positive badges
  {
    id: 'first_timer',
    name: { it: 'Prima Volta', en: 'First Timer' },
    description: { it: 'Hai partecipato alla tua prima uscita!', en: 'You joined your first outing!' },
    emoji: '🎉',
    type: 'positive',
    condition: 'first_vote',
  },
  {
    id: 'poll_master',
    name: { it: 'Re dei Sondaggi', en: 'Poll Master' },
    description: { it: 'Hai creato 10 sondaggi', en: 'Created 10 polls' },
    emoji: '📊',
    type: 'positive',
    condition: 'polls_created >= 10',
  },
  {
    id: 'voice_of_people',
    name: { it: 'Voce del Popolo', en: 'Voice of the People' },
    description: { it: 'Hai votato in 50 sondaggi', en: 'Voted in 50 polls' },
    emoji: '🗳️',
    type: 'positive',
    condition: 'votes_cast >= 50',
  },
  {
    id: 'social_butterfly',
    name: { it: 'Farfalla Sociale', en: 'Social Butterfly' },
    description: { it: 'Sei in 5 gruppi diversi', en: 'Joined 5 different groups' },
    emoji: '🦋',
    type: 'positive',
    condition: 'groups_joined >= 5',
  },
  {
    id: 'leader',
    name: { it: 'Leader Nato', en: 'Born Leader' },
    description: { it: 'Hai creato il tuo primo gruppo', en: 'Created your first group' },
    emoji: '👑',
    type: 'positive',
    condition: 'groups_created >= 1',
  },
  {
    id: 'on_fire',
    name: { it: 'On Fire!', en: 'On Fire!' },
    description: { it: 'Streak di 7 giorni consecutivi', en: '7-day streak' },
    emoji: '🔥',
    type: 'positive',
    condition: 'streak >= 7',
  },
  {
    id: 'legend',
    name: { it: 'Leggenda', en: 'Legend' },
    description: { it: 'Streak di 30 giorni consecutivi', en: '30-day streak' },
    emoji: '⭐',
    type: 'positive',
    condition: 'streak >= 30',
  },
  {
    id: 'party_animal',
    name: { it: 'Animale da Festa', en: 'Party Animal' },
    description: { it: 'Hai votato per 20 feste', en: 'Voted for 20 parties' },
    emoji: '🎊',
    type: 'positive',
    condition: 'party_votes >= 20',
  },
  {
    id: 'early_bird',
    name: { it: 'Mattiniero', en: 'Early Bird' },
    description: { it: 'Primo a votare in 10 sondaggi', en: 'First to vote in 10 polls' },
    emoji: '🐦',
    type: 'positive',
    condition: 'first_votes >= 10',
  },
  {
    id: 'night_owl',
    name: { it: 'Gufo Notturno', en: 'Night Owl' },
    description: { it: 'Hai votato dopo mezzanotte 10 volte', en: 'Voted after midnight 10 times' },
    emoji: '🦉',
    type: 'positive',
    condition: 'midnight_votes >= 10',
  },

  // Negative/fun badges
  {
    id: 'ghost',
    name: { it: 'Fantasma', en: 'Ghost' },
    description: { it: 'Non voti da più di 2 settimane', en: 'Haven\'t voted in 2+ weeks' },
    emoji: '👻',
    type: 'negative',
    condition: 'inactive_days >= 14',
  },
  {
    id: 'couch_potato',
    name: { it: 'Pantofolaio', en: 'Couch Potato' },
    description: { it: 'Hai saltato 10 uscite consecutive', en: 'Skipped 10 outings in a row' },
    emoji: '🥔',
    type: 'negative',
    condition: 'skipped_outings >= 10',
  },
  {
    id: 'maybe_master',
    name: { it: 'Re del "Forse"', en: 'Maybe Master' },
    description: { it: 'Hai cambiato voto 20 volte', en: 'Changed your vote 20 times' },
    emoji: '🤷',
    type: 'negative',
    condition: 'vote_changes >= 20',
  },
  {
    id: 'serial_flaker',
    name: { it: 'Bidone Seriale', en: 'Serial Flaker' },
    description: { it: 'Non ti presenti mai alle uscite votate', en: 'Never show up to voted outings' },
    emoji: '💨',
    type: 'negative',
    condition: 'flake_count >= 5',
  },
  {
    id: 'hermit',
    name: { it: 'Eremita', en: 'Hermit' },
    description: { it: 'Sei in un solo gruppo e non voti mai', en: 'In only one group and never vote' },
    emoji: '🏔️',
    type: 'negative',
    condition: 'groups == 1 && votes == 0',
  },
  {
    id: 'lurker',
    name: { it: 'Osservatore Silenzioso', en: 'Silent Lurker' },
    description: { it: 'Apri l\'app 30 volte senza votare', en: 'Open the app 30 times without voting' },
    emoji: '👀',
    type: 'negative',
    condition: 'app_opens >= 30 && votes == 0',
  },
  {
    id: 'last_minute',
    name: { it: 'Ultimo Minuto', en: 'Last Minute' },
    description: { it: 'Voti sempre negli ultimi 5 minuti', en: 'Always vote in the last 5 minutes' },
    emoji: '⏰',
    type: 'neutral',
    condition: 'last_minute_votes >= 10',
  },
  {
    id: 'contrarian',
    name: { it: 'Bastian Contrario', en: 'Contrarian' },
    description: { it: 'Voti sempre l\'opzione meno popolare', en: 'Always vote for the least popular option' },
    emoji: '🙃',
    type: 'neutral',
    condition: 'contrarian_votes >= 15',
  },
];

export function getBadgeById(id: string): BadgeDefinition | undefined {
  return BADGES.find(b => b.id === id);
}

export function getBadgesByType(type: 'positive' | 'negative' | 'neutral'): BadgeDefinition[] {
  return BADGES.filter(b => b.type === type);
}
