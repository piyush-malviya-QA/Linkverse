import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import './polyfills';

// Replace with your Supabase URL and anon key
const supabaseUrl = 'https://zqpladonyrcoirjmeykz.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpxcGxhZG9ueXJjb2lyam1leWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTEzNjk3ODgsImV4cCI6MjA2Njk0NTc4OH0.Lnod-9OZ55-8DrPoyxadNnrxQ2pg_vTL77faefJqTAo';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
    },
});