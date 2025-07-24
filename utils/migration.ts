import * as FileSystem from 'expo-file-system';
import { Alert } from 'react-native';
import { Link } from '../interfaces/interfaces';
import { supabase } from './supabase';

/**
 * Migrates local links to Supabase database for the authenticated user
 */
export async function migrateLocalLinksToSupabase(userId: string): Promise<boolean> {
  try {
    // Check if we have local links
    const fileUri = FileSystem.documentDirectory + 'links.json';
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    
    if (!fileInfo.exists) {
      return false;
    }
    
    // Read local links
    const fileContent = await FileSystem.readAsStringAsync(fileUri);
    const localLinks: Link[] = JSON.parse(fileContent);
    
    if (localLinks.length === 0) {
      return false;
    }
    
    // Check if user already has links in Supabase
    const { data: existingLinks, error: checkError } = await supabase
      .from('links')
      .select('id')
      .eq('user_id', userId)
      .limit(1);
      
    if (checkError) {
      return false;
    }
    
    if (existingLinks && existingLinks.length > 0) {
      // User already has links in Supabase, ask if they want to merge
      return new Promise((resolve) => {
        Alert.alert(
          'Existing Links Found',
          'You already have links stored in the cloud. Would you like to merge your local links with your cloud data?',
          [
            {
              text: 'Keep Cloud Data Only',
              style: 'cancel',
              onPress: () => resolve(false)
            },
            {
              text: 'Merge Data',
              onPress: async () => {
                const success = await performMigration(localLinks, userId);
                resolve(success);
              }
            }
          ]
        );
      });
    } else {
      // No existing links, proceed with migration
      return await performMigration(localLinks, userId);
    }
  } catch (error) {
    return false;
  }
}

async function performMigration(localLinks: Link[], userId: string): Promise<boolean> {
  try {
    // Transform links to Supabase format
    const supabaseLinks = localLinks.map(link => ({
      user_id: userId,
      url: link.url,
      title: link.title,
      description: link.description || '',
      category: link.category?.name || link.aiClassification?.category || 'Other',
      is_favorite: link.isFavorite || false,
      created_at: link.timestamp || new Date().toISOString(),
      // Add any other fields you want to migrate
    }));
    
    // Insert links in batches to avoid payload size limits
    const batchSize = 50;
    for (let i = 0; i < supabaseLinks.length; i += batchSize) {
      const batch = supabaseLinks.slice(i, i + batchSize);
      const { error } = await supabase.from('links').insert(batch);
      
      if (error) {
        return false;
      }
    }
    
    return true;
  } catch (error) {
    return false;
  }
}