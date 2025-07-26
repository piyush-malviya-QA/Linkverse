# Link Migration Implementation Guide

## Problem

Users who save links before authenticating will lose their data continuity when the app requires login. Currently, pre-auth links are stored locally but not associated with the authenticated user account.

## Solution

Implement automatic link migration that:
1. Detects existing links after successful authentication
2. Prompts user to keep or discard their pre-auth links  
3. Associates kept links with their authenticated user account
4. Optionally backs up links to cloud storage

## Implementation Steps

### 1. Update Link Interface (✅ Done)

The `Link` interface has been updated to include migration fields:
- `userId?`: Associate link with authenticated user
- `migratedAt?`: Timestamp when link was migrated  
- `preMigrationId?`: Original ID before migration

### 2. Use Migration Utility

Import and use the migration functions in your authentication flow:

```typescript
import { showMigrationPrompt, hasUserMigratedLinks } from '../utils/userLinkMigration';
```

### 3. Integrate with Authentication

**In your AuthContext's signIn method:**
```typescript
// After successful authentication
setTimeout(async () => {
  const userId = user?.id;
  if (userId) {
    const alreadyMigrated = await hasUserMigratedLinks(userId);
    if (!alreadyMigrated) {
      await showMigrationPrompt(userId);
    }
  }
}, 1000);
```

**In your AuthContext's signUp method:**
```typescript  
// After successful registration
setTimeout(async () => {
  if (data.user?.id) {
    await showMigrationPrompt(data.user.id);
  }
}, 1000);
```

### 4. Optional: Create Migration Debug Screen

Add migration status to your Profile screen for debugging:

```typescript
import { getMigrationStatus } from '../utils/userLinkMigration';

// In your Profile component
const [migrationStatus, setMigrationStatus] = useState(null);

useEffect(() => {
  getMigrationStatus().then(setMigrationStatus);
}, []);

// Display migration info
{migrationStatus && (
  <View>
    <Text>Links: {migrationStatus.linksCount}</Text>
    <Text>Migrated: {migrationStatus.migratedCount}</Text>
  </View>
)}
```

## User Experience Flow

1. **New User**: Saves 5 links without authenticating
2. **Authentication**: User signs up for an account  
3. **Migration Prompt**: "We found 5 links you saved before signing up. Keep them?"
4. **User Choice**: 
   - "Keep Links" → Links are associated with user account
   - "Discard Links" → Links are cleared (with backup)
5. **Confirmation**: "Successfully saved 5 links to your account"

## Benefits

- ✅ **Data Continuity**: Users don't lose their pre-auth work
- ✅ **User Choice**: Users can decide what to do with existing data
- ✅ **Backup Safety**: Creates backups before any destructive operations  
- ✅ **Cloud Sync Ready**: Prepared for future Supabase integration
- ✅ **Debug Friendly**: Status tracking for troubleshooting

## Testing Scenarios

1. **Fresh Install → Auth**: No migration prompt (no existing links)
2. **Guest Usage → Signup**: Migration prompt appears
3. **Guest Usage → Login**: Migration prompt appears  
4. **Already Migrated → Login**: No migration prompt
5. **Migration Declined → Re-login**: Links are gone (as expected)

## Future Enhancements

- **Cloud Sync**: Automatically sync migrated links to Supabase
- **Bulk Migration**: Handle large link collections efficiently
- **Rollback**: Ability to undo migration if needed
- **Multi-Device**: Merge links across multiple devices
