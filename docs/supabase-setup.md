# Supabase Authentication Setup for LinkVerse

This guide will help you set up Supabase authentication for the LinkVerse app.

## 1. Create a Supabase Project

1. Go to [Supabase](https://supabase.com/) and sign up or log in
2. Create a new project
3. Choose a name for your project and set a secure database password
4. Choose a region closest to your users
5. Wait for your project to be created (this may take a few minutes)

## 2. Get Your API Keys

1. In your Supabase project dashboard, go to Settings > API
2. Copy the "URL" and "anon public" key
3. Open `utils/supabase.ts` in your project
4. Replace the placeholder values with your actual Supabase URL and anon key:

```typescript
const supabaseUrl = 'YOUR_SUPABASE_URL';
const supabaseAnonKey = 'YOUR_SUPABASE_ANON_KEY';
```

## 3. Set Up Database Schema

1. In your Supabase project dashboard, go to SQL Editor
2. Create a new query
3. Copy and paste the contents of `scripts/supabase-schema.sql`
4. Run the query to create the necessary tables and security policies

## 4. Configure Authentication Providers

### Email/Password Authentication

1. In your Supabase project dashboard, go to Authentication > Providers
2. Make sure "Email" is enabled
3. Configure email templates for confirmation, magic link, and password reset

### Social Providers (Optional)

To enable Google authentication:

1. Go to Authentication > Providers > Google
2. Follow the instructions to create OAuth credentials in Google Cloud Console
3. Add your redirect URL (provided by Supabase)
4. Enable the Google provider

To enable Apple authentication:

1. Go to Authentication > Providers > Apple
2. Follow the instructions to create credentials in Apple Developer Portal
3. Add your redirect URL (provided by Supabase)
4. Enable the Apple provider

## 5. Configure Deep Links for Password Reset

1. In your Supabase project dashboard, go to Authentication > URL Configuration
2. Add your app's URL scheme: `linkverse://reset-password`
3. This will allow password reset emails to open your app

## 6. Testing Your Setup

1. Run your app
2. Try to sign up with a new account
3. Verify that you can log in with the created account
4. Test the password reset functionality
5. If you enabled social providers, test those as well

## Troubleshooting

- If authentication is not working, check your API keys and make sure they are correctly set in `utils/supabase.ts`
- For social login issues, verify your OAuth credentials and redirect URLs
- Check the Supabase logs in the dashboard for any errors
- Ensure your app has internet permissions in the app.json file

## Additional Resources

- [Supabase Auth Documentation](https://supabase.com/docs/guides/auth)
- [React Native Supabase Guide](https://supabase.com/docs/guides/getting-started/tutorials/with-react-native)
- [Expo Authentication Guide](https://docs.expo.dev/guides/authentication/)