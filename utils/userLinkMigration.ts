import * as FileSystem from 'expo-file-system';
import { Alert } from 'react-native';
import { Link } from '../interfaces/interfaces';
import { supabase } from './supabase';

export interface MigrationResult {
  success: boolean;
  linksCount: number;
  error?: string;
}

/**
 * Check if there are existing links that need migration
 */
export async function checkForExistingLinks(): Promise<boolean> {
  try {
    const fileUri = FileSystem.documentDirectory + 'links.json';
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    
    if (!fileInfo.exists) {
      return false;
    }
    
    const fileContent = await FileSystem.readAsStringAsync(fileUri);
    const links: Link[] = JSON.parse(fileContent);
    
    return links.length > 0;
  } catch (error) {
    return false;
  }
}

/**
 * Get count of existing links for display purposes
 */
export async function getExistingLinksCount(): Promise<number> {
  try {
    const fileUri = FileSystem.documentDirectory + 'links.json';
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    
    if (!fileInfo.exists) {
      return 0;
    }
    
    const fileContent = await FileSystem.readAsStringAsync(fileUri);
    const links: Link[] = JSON.parse(fileContent);
    
    return links.length;
  } catch (error) {
    return 0;
  }
}

/**
 * Show migration prompt to user after successful authentication
 */
export async function showMigrationPrompt(userId: string): Promise<void> {
  const linksCount = await getExistingLinksCount();
  
  if (linksCount === 0) {
    return;
  }

  return new Promise((resolve) => {
    Alert.alert(
      'Keep Your Saved Links?',
      `We found ${linksCount} link${linksCount > 1 ? 's' : ''} you saved before signing up. Would you like to keep them in your account?`,
      [
        {
          text: 'Discard Links',
          style: 'destructive',
          onPress: async () => {
            await discardExistingLinks();
            resolve();
          }
        },
        {
          text: 'Keep Links',
          onPress: async () => {
            const result = await migrateLinksToUser(userId);
            if (result.success) {
              Alert.alert(
                'Links Saved!',
                `Successfully saved ${result.linksCount} links to your account.`,
                [{ text: 'OK', onPress: () => resolve() }]
              );
            } else {
              Alert.alert(
                'Migration Failed',
                result.error || 'Could not save your existing links. They will remain on your device.',
                [{ text: 'OK', onPress: () => resolve() }]
              );
            }
          }
        }
      ],
      { cancelable: false }
    );
  });
}

/**
 * Migrate existing local links to be associated with authenticated user
 */
export async function migrateLinksToUser(userId: string): Promise<MigrationResult> {
  try {
    const fileUri = FileSystem.documentDirectory + 'links.json';
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    
    if (!fileInfo.exists) {
      return { success: false, linksCount: 0, error: 'No existing links found' };
    }
    
    // Read existing links
    const fileContent = await FileSystem.readAsStringAsync(fileUri);
    const existingLinks: Link[] = JSON.parse(fileContent);
    
    if (existingLinks.length === 0) {
      return { success: true, linksCount: 0 };
    }

    // Create backup before migration
    await createMigrationBackup();
    
    // Associate links with user and add migration metadata
    const migratedLinks: Link[] = existingLinks.map(link => ({
      ...link,
      userId: userId, // Associate with authenticated user
      migratedAt: new Date().toISOString(),
      preMigrationId: link.id, // Keep original ID for reference
    }));

    // Save updated links locally
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(migratedLinks));
    
    // Optional: Also backup to Supabase if you want cloud sync
    try {
      await backupLinksToSupabase(migratedLinks, userId);
    } catch (cloudError) {
      // Cloud backup failed, but local migration succeeded
      console.log('Cloud backup failed, but local migration succeeded:', cloudError);
    }
    
    return { 
      success: true, 
      linksCount: migratedLinks.length 
    };
    
  } catch (error) {
    return { 
      success: false, 
      linksCount: 0, 
      error: error instanceof Error ? error.message : 'Unknown error' 
    };
  }
}

/**
 * Create a backup of links before migration
 */
async function createMigrationBackup(): Promise<void> {
  try {
    const fileUri = FileSystem.documentDirectory + 'links.json';
    const backupUri = FileSystem.documentDirectory + `links_pre_migration_backup_${Date.now()}.json`;
    
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (fileInfo.exists) {
      await FileSystem.copyAsync({
        from: fileUri,
        to: backupUri
      });
    }
  } catch (error) {
    // Backup failed, but don't stop migration
    console.log('Backup creation failed:', error);
  }
}

/**
 * Backup migrated links to Supabase for cloud storage
 */
async function backupLinksToSupabase(links: Link[], userId: string): Promise<void> {
  try {
    // Transform links to Supabase format
    const supabaseLinks = links.map(link => ({
      user_id: userId,
      url: link.url,
      title: link.title,
      description: link.description || '',
      category: link.category?.name || link.aiClassification?.category || 'General',
      subcategory: link.aiClassification?.subcategory || '',
      platform: link.aiClassification?.platform || '',
      is_favorite: link.isFavorite || false,
      created_at: link.createdAt || new Date().toISOString(),
      migrated_at: new Date().toISOString(),
      original_id: link.preMigrationId || link.id,
    }));
    
    // Insert links in batches to avoid payload size limits
    const batchSize = 50;
    for (let i = 0; i < supabaseLinks.length; i += batchSize) {
      const batch = supabaseLinks.slice(i, i + batchSize);
      const { error } = await supabase.from('user_links').insert(batch);
      
      if (error) {
        throw error;
      }
    }
  } catch (error) {
    throw error;
  }
}

/**
 * Discard existing links (user chose not to keep them)
 */
async function discardExistingLinks(): Promise<void> {
  try {
    // Create backup before discarding (just in case)
    await createMigrationBackup();
    
    // Clear the links file
    const fileUri = FileSystem.documentDirectory + 'links.json';
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify([]));
  } catch (error) {
    // Failed to discard, but don't show error to user
    console.log('Failed to discard existing links:', error);
  }
}

/**
 * Check if links have already been migrated for a user
 */
export async function hasUserMigratedLinks(userId: string): Promise<boolean> {
  try {
    const fileUri = FileSystem.documentDirectory + 'links.json';
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    
    if (!fileInfo.exists) {
      return false;
    }
    
    const fileContent = await FileSystem.readAsStringAsync(fileUri);
    const links: Link[] = JSON.parse(fileContent);
    
    // Check if any links have the userId or migratedAt fields
    return links.some(link => 
      (link as any).userId === userId || 
      (link as any).migratedAt
    );
  } catch (error) {
    return false;
  }
}

/**
 * Get migration status for debugging
 */
export async function getMigrationStatus(): Promise<{
  hasLinks: boolean;
  linksCount: number;
  hasMigratedLinks: boolean;
  migratedCount: number;
}> {
  try {
    const fileUri = FileSystem.documentDirectory + 'links.json';
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    
    if (!fileInfo.exists) {
      return {
        hasLinks: false,
        linksCount: 0,
        hasMigratedLinks: false,
        migratedCount: 0
      };
    }
    
    const fileContent = await FileSystem.readAsStringAsync(fileUri);
    const links: Link[] = JSON.parse(fileContent);
    
    const migratedLinks = links.filter(link => 
      (link as any).migratedAt || (link as any).userId
    );
    
    return {
      hasLinks: links.length > 0,
      linksCount: links.length,
      hasMigratedLinks: migratedLinks.length > 0,
      migratedCount: migratedLinks.length
    };
  } catch (error) {
    return {
      hasLinks: false,
      linksCount: 0,
      hasMigratedLinks: false,
      migratedCount: 0
    };
  }
}
