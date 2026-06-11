export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  xp: number;
  level: number;
  badges: string[];
  streak_count: number;
  last_activity_date: string | null;
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  emoji: string;
  color_theme: string;
  created_by: string;
  invite_code: string;
  image_url?: string | null;
  created_at: string;
  member_count?: number;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'member';
  joined_at: string;
  profiles?: Profile;
}

export interface DefaultActivity {
  id: string;
  group_id: string;
  name: string;
  emoji: string;
  location: string | null;
  category: string;
  created_by: string;
}

export interface Poll {
  id: string;
  group_id: string;
  title: string;
  target_date: string;
  status: 'active' | 'closed' | 'expired';
  created_by: string;
  created_at: string;
  expires_at: string | null;
  justice_user_id?: string | null;
  groups?: Group;
  profiles?: Profile;
  poll_options?: PollOption[];
}

export interface PollOption {
  id: string;
  poll_id: string;
  activity_id: string | null;
  custom_text: string | null;
  custom_emoji: string;
  default_activities?: DefaultActivity;
  votes?: Vote[];
  vote_count?: number;
}

export interface Vote {
  id: string;
  poll_id: string;
  option_id: string;
  user_id: string;
  weight: number;
  voted_at: string;
  profiles?: Profile;
}

export interface XPEvent {
  id: string;
  user_id: string;
  event_type: string;
  xp_amount: number;
  reference_id: string | null;
  created_at: string;
}

// Badge definitions
export interface BadgeDefinition {
  id: string;
  name: Record<string, string>;
  description: Record<string, string>;
  emoji: string;
  type: 'positive' | 'negative' | 'neutral';
  condition: string;
}

// i18n
export type Locale = 'it' | 'en';

export interface TranslationStrings {
  [key: string]: string | TranslationStrings;
}
