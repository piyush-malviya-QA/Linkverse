-- Enhanced QR Friend System Database Schema
-- Run this in your Supabase SQL editor

-- First, let's enhance the existing profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS masked_uid TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS display_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT true;

-- Create friends table for bidirectional friendships
CREATE TABLE IF NOT EXISTS public.friends (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  friend_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT CHECK (status IN ('accepted')) DEFAULT 'accepted',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, friend_id)
);

-- Create friend requests table
CREATE TABLE IF NOT EXISTS public.friend_requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  receiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT DEFAULT 'Hi! Let''s be friends on LinkVerse!',
  status TEXT CHECK (status IN ('pending', 'accepted', 'declined')) DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(sender_id, receiver_id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS profiles_username_idx ON public.profiles (username);
CREATE INDEX IF NOT EXISTS profiles_masked_uid_idx ON public.profiles (masked_uid);
CREATE INDEX IF NOT EXISTS friends_user_id_idx ON public.friends (user_id);
CREATE INDEX IF NOT EXISTS friends_friend_id_idx ON public.friends (friend_id);
CREATE INDEX IF NOT EXISTS friend_requests_sender_idx ON public.friend_requests (sender_id);
CREATE INDEX IF NOT EXISTS friend_requests_receiver_idx ON public.friend_requests (receiver_id);
CREATE INDEX IF NOT EXISTS friend_requests_status_idx ON public.friend_requests (status);

-- Function to generate masked UID (format: LV + 8 random chars)
CREATE OR REPLACE FUNCTION generate_masked_uid()
RETURNS TEXT AS $$
DECLARE
  chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  result TEXT := 'LV';
  i INTEGER;
BEGIN
  FOR i IN 1..8 LOOP
    result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Function to generate unique username from full name
CREATE OR REPLACE FUNCTION generate_username_suggestion(base_name TEXT)
RETURNS TEXT AS $$
DECLARE
  clean_name TEXT;
  suggested_username TEXT;
  counter INTEGER := 0;
BEGIN
  -- Clean the base name (remove spaces, special chars, make lowercase)
  clean_name := lower(regexp_replace(base_name, '[^a-zA-Z0-9]', '', 'g'));
  
  -- Limit to 15 characters
  clean_name := substr(clean_name, 1, 15);
  
  -- If empty after cleaning, use 'user'
  IF clean_name = '' THEN
    clean_name := 'user';
  END IF;
  
  suggested_username := clean_name;
  
  -- Check if username exists and increment counter if needed
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = suggested_username) LOOP
    counter := counter + 1;
    suggested_username := clean_name || counter::text;
  END LOOP;
  
  RETURN suggested_username;
END;
$$ LANGUAGE plpgsql;

-- Enhanced function to handle new user profiles with masked UID and username
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  user_name TEXT;
  suggested_username TEXT;
  new_masked_uid TEXT;
BEGIN
  user_name := COALESCE(new.raw_user_meta_data->>'full_name', 'User');
  
  -- Generate unique username
  suggested_username := generate_username_suggestion(user_name);
  
  -- Generate unique masked UID
  LOOP
    new_masked_uid := generate_masked_uid();
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.profiles WHERE masked_uid = new_masked_uid);
  END LOOP;
  
  INSERT INTO public.profiles (id, name, username, masked_uid, display_name)
  VALUES (
    new.id, 
    user_name,
    suggested_username,
    new_masked_uid,
    user_name
  );
  
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Enable RLS on new tables
ALTER TABLE public.friends ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies for friends table
CREATE POLICY "Users can view their own friends" 
  ON public.friends 
  FOR SELECT 
  USING (auth.uid() = user_id OR auth.uid() = friend_id);

CREATE POLICY "Users can manage their own friendships" 
  ON public.friends 
  FOR ALL 
  USING (auth.uid() = user_id);

-- RLS Policies for friend requests table
CREATE POLICY "Users can view friend requests involving them" 
  ON public.friend_requests 
  FOR SELECT 
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

CREATE POLICY "Users can send friend requests" 
  ON public.friend_requests 
  FOR INSERT 
  WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Users can update friend requests sent to them" 
  ON public.friend_requests 
  FOR UPDATE 
  USING (auth.uid() = receiver_id);

CREATE POLICY "Users can delete their own sent requests" 
  ON public.friend_requests 
  FOR DELETE 
  USING (auth.uid() = sender_id);

-- Enhanced profile policies for friend discovery
CREATE POLICY "Public profiles are discoverable" 
  ON public.profiles 
  FOR SELECT 
  USING (
    auth.role() = 'authenticated' AND 
    (is_public = true OR auth.uid() = id)
  );

-- Function to safely find user by masked UID (for QR scanning)
CREATE OR REPLACE FUNCTION find_user_by_masked_uid(search_masked_uid TEXT)
RETURNS TABLE(
  id UUID,
  name TEXT,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.name,
    p.username,
    p.display_name,
    p.avatar_url,
    p.bio
  FROM public.profiles p
  WHERE p.masked_uid = search_masked_uid 
    AND p.is_public = true
    AND p.id != auth.uid(); -- Don't return current user
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if users are already friends
CREATE OR REPLACE FUNCTION are_users_friends(user1_id UUID, user2_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.friends 
    WHERE (user_id = user1_id AND friend_id = user2_id)
       OR (user_id = user2_id AND friend_id = user1_id)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get friend request status between users
CREATE OR REPLACE FUNCTION get_friend_request_status(user1_id UUID, user2_id UUID)
RETURNS TEXT AS $$
DECLARE
  request_status TEXT;
BEGIN
  SELECT status INTO request_status
  FROM public.friend_requests 
  WHERE (sender_id = user1_id AND receiver_id = user2_id)
     OR (sender_id = user2_id AND receiver_id = user1_id)
  ORDER BY created_at DESC
  LIMIT 1;
  
  RETURN COALESCE(request_status, 'none');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;