-- =============================================
-- VFQ - Voglio Fare Qualcosa
-- Supabase Database Schema
-- =============================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================
-- Helper function: check group membership
-- =============================================
CREATE OR REPLACE FUNCTION is_group_member(p_group_id uuid)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM group_members 
    WHERE group_id = p_group_id 
    AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================
-- 1. PROFILES
-- =============================================
CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  full_name text,
  avatar_url text,
  bio text,
  xp integer DEFAULT 0,
  level integer DEFAULT 1,
  badges text[] DEFAULT '{}',
  streak_count integer DEFAULT 0,
  last_activity_date date,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public profiles are viewable by everyone" ON profiles
  FOR SELECT USING (true);

CREATE POLICY "Users can insert their own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- Trigger: auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO profiles (id, username, full_name, avatar_url)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8)),
    COALESCE(new.raw_user_meta_data->>'full_name', ''),
    COALESCE(new.raw_user_meta_data->>'avatar_url', '')
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- =============================================
-- 2. GROUPS
-- =============================================
CREATE TABLE groups (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name text NOT NULL,
  description text,
  emoji text DEFAULT '👥',
  color_theme text DEFAULT '#7c5cff',
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  invite_code text UNIQUE DEFAULT substr(md5(random()::text), 1, 8),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Groups viewable by members" ON groups
  FOR SELECT USING (is_group_member(id));

CREATE POLICY "Authenticated users can create groups" ON groups
  FOR INSERT WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Only creator can update group" ON groups
  FOR UPDATE USING (auth.uid() = created_by);

CREATE POLICY "Only creator can delete group" ON groups
  FOR DELETE USING (auth.uid() = created_by);

-- Allow anyone to search by invite code (for joining)
CREATE POLICY "Anyone can search groups by invite code" ON groups
  FOR SELECT USING (true);

-- =============================================
-- 3. GROUP MEMBERS
-- =============================================
CREATE TABLE group_members (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  role text DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  joined_at timestamptz DEFAULT now(),
  UNIQUE(group_id, user_id)
);

ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;

-- Use a security definer function to avoid recursion
CREATE OR REPLACE FUNCTION auth_user_is_member_of(p_group_id uuid)
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM group_members 
    WHERE group_id = p_group_id AND user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER;

CREATE POLICY "Members can view group members" ON group_members
  FOR SELECT USING (auth_user_is_member_of(group_id));

CREATE POLICY "Users can join groups" ON group_members
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can leave groups" ON group_members
  FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_group_members_group ON group_members(group_id);
CREATE INDEX idx_group_members_user ON group_members(user_id);

-- =============================================
-- 4. DEFAULT ACTIVITIES
-- =============================================
CREATE TABLE default_activities (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  name text NOT NULL,
  emoji text DEFAULT '📍',
  location text,
  category text DEFAULT 'other',
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL
);

ALTER TABLE default_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view group activities" ON default_activities
  FOR SELECT USING (is_group_member(group_id));

CREATE POLICY "Members can add activities" ON default_activities
  FOR INSERT WITH CHECK (is_group_member(group_id) AND auth.uid() = created_by);

CREATE POLICY "Creator can update activities" ON default_activities
  FOR UPDATE USING (auth.uid() = created_by);

CREATE POLICY "Creator can delete activities" ON default_activities
  FOR DELETE USING (auth.uid() = created_by);

-- =============================================
-- 5. POLLS
-- =============================================
CREATE TABLE polls (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  title text NOT NULL,
  target_date date NOT NULL DEFAULT CURRENT_DATE,
  status text DEFAULT 'active' CHECK (status IN ('active', 'closed', 'expired')),
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz
);

ALTER TABLE polls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view group polls" ON polls
  FOR SELECT USING (is_group_member(group_id));

CREATE POLICY "Members can create polls" ON polls
  FOR INSERT WITH CHECK (is_group_member(group_id) AND auth.uid() = created_by);

CREATE POLICY "Creator can update polls" ON polls
  FOR UPDATE USING (auth.uid() = created_by);

CREATE POLICY "Creator can delete polls" ON polls
  FOR DELETE USING (auth.uid() = created_by);

CREATE INDEX idx_polls_group ON polls(group_id);
CREATE INDEX idx_polls_date ON polls(target_date);
CREATE INDEX idx_polls_status ON polls(status);

-- =============================================
-- 6. POLL OPTIONS
-- =============================================
CREATE TABLE poll_options (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  poll_id uuid REFERENCES polls(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES default_activities(id) ON DELETE SET NULL,
  custom_text text,
  custom_emoji text DEFAULT '📍'
);

ALTER TABLE poll_options ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view poll options" ON poll_options
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM polls WHERE polls.id = poll_options.poll_id AND is_group_member(polls.group_id))
  );

CREATE POLICY "Poll creator can add options" ON poll_options
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM polls WHERE polls.id = poll_options.poll_id AND polls.created_by = auth.uid())
  );

CREATE POLICY "Poll creator can delete options" ON poll_options
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM polls WHERE polls.id = poll_options.poll_id AND polls.created_by = auth.uid())
  );

-- =============================================
-- 7. VOTES
-- =============================================
CREATE TABLE votes (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  poll_id uuid REFERENCES polls(id) ON DELETE CASCADE,
  option_id uuid REFERENCES poll_options(id) ON DELETE CASCADE,
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  voted_at timestamptz DEFAULT now(),
  UNIQUE(poll_id, user_id)
);

ALTER TABLE votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view votes" ON votes
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM polls WHERE polls.id = votes.poll_id AND is_group_member(polls.group_id))
  );

CREATE POLICY "Members can vote" ON votes
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM polls WHERE polls.id = votes.poll_id AND is_group_member(polls.group_id) AND polls.status = 'active')
  );

CREATE POLICY "Users can change their vote" ON votes
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can remove their vote" ON votes
  FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_votes_poll ON votes(poll_id);
CREATE INDEX idx_votes_option ON votes(option_id);
CREATE INDEX idx_votes_user ON votes(user_id);

-- =============================================
-- 8. XP EVENTS (for tracking)
-- =============================================
CREATE TABLE xp_events (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  xp_amount integer NOT NULL,
  reference_id uuid,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE xp_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own xp events" ON xp_events
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "System can insert xp events" ON xp_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- =============================================
-- FUNCTIONS
-- =============================================

-- Award XP to a user
CREATE OR REPLACE FUNCTION award_xp(
  p_user_id uuid,
  p_event_type text,
  p_xp_amount integer,
  p_reference_id uuid DEFAULT NULL
)
RETURNS void AS $$
BEGIN
  -- Insert XP event
  INSERT INTO xp_events (user_id, event_type, xp_amount, reference_id)
  VALUES (p_user_id, p_event_type, p_xp_amount, p_reference_id);
  
  -- Update user's total XP
  UPDATE profiles 
  SET xp = xp + p_xp_amount,
      level = GREATEST(1, FLOOR(LOG(2, GREATEST(xp + p_xp_amount, 1) / 50.0 + 1)) + 1)::integer
  WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Generate a new invite code
CREATE OR REPLACE FUNCTION generate_invite_code()
RETURNS text AS $$
BEGIN
  RETURN upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
END;
$$ LANGUAGE plpgsql;

-- =============================================
-- REALTIME: Enable for live updates
-- =============================================
ALTER PUBLICATION supabase_realtime ADD TABLE votes;
ALTER PUBLICATION supabase_realtime ADD TABLE polls;
ALTER PUBLICATION supabase_realtime ADD TABLE poll_options;

-- =============================================
-- STORAGE: Avatar bucket
-- =============================================
-- Run this in the Supabase Dashboard > Storage
-- INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true);
-- CREATE POLICY "Avatar images are publicly accessible" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
-- CREATE POLICY "Users can upload their own avatar" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
-- CREATE POLICY "Users can update their own avatar" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
