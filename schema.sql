-- ==========================================================
-- VFQ — Voglio Fare Qualcosa Database Schema
-- Paste this script into the Supabase SQL Editor and run it.
-- ==========================================================

-- 1. Profiles Table (linked to Supabase Auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  xp INTEGER DEFAULT 0 NOT NULL,
  level INTEGER DEFAULT 1 NOT NULL,
  badges TEXT[] DEFAULT '{}'::TEXT[] NOT NULL,
  streak_count INTEGER DEFAULT 0 NOT NULL,
  last_activity_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Groups Table
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  emoji TEXT DEFAULT '👥' NOT NULL,
  color_theme TEXT DEFAULT 'purple' NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  invite_code TEXT UNIQUE NOT NULL,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Group Members (junction table)
CREATE TABLE IF NOT EXISTS public.group_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  role TEXT DEFAULT 'member' NOT NULL, -- 'owner', 'admin', 'member'
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(group_id, user_id)
);

-- 4. Default Activities (Places/Things the group usually does)
CREATE TABLE IF NOT EXISTS public.default_activities (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  emoji TEXT DEFAULT '📍' NOT NULL,
  location TEXT,
  category TEXT DEFAULT 'other' NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Polls Table
CREATE TABLE IF NOT EXISTS public.polls (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  target_date DATE NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL, -- 'active', 'closed', 'expired'
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  justice_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE(group_id, target_date)
);

-- 6. Poll Options Table
CREATE TABLE IF NOT EXISTS public.poll_options (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  poll_id UUID REFERENCES public.polls(id) ON DELETE CASCADE NOT NULL,
  activity_id UUID REFERENCES public.default_activities(id) ON DELETE SET NULL,
  custom_text TEXT,
  custom_emoji TEXT DEFAULT '📍' NOT NULL
);

-- 7. Votes Table
CREATE TABLE IF NOT EXISTS public.votes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  poll_id UUID REFERENCES public.polls(id) ON DELETE CASCADE NOT NULL,
  option_id UUID REFERENCES public.poll_options(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  weight INTEGER DEFAULT 1 NOT NULL, -- 1 for standard vote, 2 for Justice Goddess double vote
  voted_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(option_id, user_id)
);

-- 8. XP Events (gamification logs)
CREATE TABLE IF NOT EXISTS public.xp_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  event_type TEXT NOT NULL, -- 'CREATE_POLL', 'VOTE', 'JOIN_GROUP', 'CREATE_GROUP'
  xp_amount INTEGER NOT NULL,
  reference_id UUID,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==========================================================
-- Triggers and Functions
-- ==========================================================

-- Function to handle new user registration in Supabase Auth
-- Automatically inserts a new profile for the user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name, avatar_url, xp, level, badges)
  VALUES (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8)),
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url',
    0,
    1,
    '{}'::TEXT[]
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to execute the function on signup
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Trigger / function to recalculate user level and streak on XP insertion
CREATE OR REPLACE FUNCTION public.on_xp_earned()
RETURNS TRIGGER AS $$
DECLARE
  current_xp INTEGER;
  new_level INTEGER;
  calc_xp INTEGER;
  threshold INTEGER;
BEGIN
  -- 1. Get current accumulated XP
  SELECT xp INTO current_xp FROM public.profiles WHERE id = new.user_id;
  
  -- Add the new event's XP
  current_xp := current_xp + new.xp_amount;
  
  -- Calculate level (Level 1: 0-99 XP, Level 2: 100 XP, etc. with x1.5 threshold increase)
  new_level := 1;
  threshold := 100;
  calc_xp := current_xp;
  
  WHILE calc_xp >= threshold LOOP
    calc_xp := calc_xp - threshold;
    new_level := new_level + 1;
    threshold := floor(threshold * 1.5);
  END LOOP;

  -- 2. Update profile with new level and XP
  UPDATE public.profiles
  SET 
    xp = current_xp,
    level = new_level,
    last_activity_date = now()
  WHERE id = new.user_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_xp_event_inserted
  AFTER INSERT ON public.xp_events
  FOR EACH ROW EXECUTE FUNCTION public.on_xp_earned();
