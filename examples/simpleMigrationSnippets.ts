// Simple integration snippets for your existing AuthContext.tsx
// Add these imports and code snippets to your current AuthContext

// 1. ADD IMPORT
import { showMigrationPrompt, hasUserMigratedLinks } from '../utils/userLinkMigration';

// 2. MODIFY YOUR EXISTING signIn METHOD
// Add this code after successful authentication (after `if (error) throw error;`):

/*
// After successful sign in, check for migration
setTimeout(async () => {
  try {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    if (userId) {
      // Check if this user has already migrated their links
      const alreadyMigrated = await hasUserMigratedLinks(userId);
      
      if (!alreadyMigrated) {
        // Show migration prompt for new authenticated users
        await showMigrationPrompt(userId);
      }
    }
  } catch (migrationError) {
    // Migration failed, but don't prevent login
    console.log('Migration check failed:', migrationError);
  }
}, 1000);
*/

// 3. MODIFY YOUR EXISTING signUp METHOD  
// Add this code after successful registration (after `if (data.user) {`):

/*
// After successful sign up, check for migration
setTimeout(async () => {
  try {
    if (data.user?.id) {
      // Always show migration prompt for new users (they can't have migrated before)
      await showMigrationPrompt(data.user.id);
    }
  } catch (migrationError) {
    // Migration failed, but don't prevent signup
    console.log('Migration check failed:', migrationError);
  }
}, 1000);
*/

// 4. USAGE EXAMPLE
// The migration will automatically trigger after successful login/signup
// User will see a prompt like: "We found 5 links you saved before signing up. Keep them?"
// - If they choose "Keep Links": Links are associated with their account
// - If they choose "Discard Links": Links are cleared (with backup)
