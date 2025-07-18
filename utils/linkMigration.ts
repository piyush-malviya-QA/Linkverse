import * as FileSystem from 'expo-file-system';
import { Link } from '../interfaces/interfaces';
import { categorizeLinkWithAI } from './linkCategorization';

/**
 * Migration utility to re-categorize existing links
 * This can be used when the categorization logic is updated
 */
export async function migrateLinkCategories(): Promise<void> {
    try {
        const fileUri = FileSystem.documentDirectory + 'links.json';
        
        // Check if file exists
        const fileInfo = await FileSystem.getInfoAsync(fileUri);
        if (!fileInfo.exists) {
            console.log('No links file found, migration not needed');
            return;
        }

        // Read existing links
        const fileContent = await FileSystem.readAsStringAsync(fileUri);
        const links: Link[] = JSON.parse(fileContent);

        if (links.length === 0) {
            console.log('No links to migrate');
            return;
        }

        console.log(`Starting migration of ${links.length} links...`);
        
        // Re-categorize each link with AI
        const updatedLinks = await Promise.all(links.map(async link => {
            try {
                const result = await categorizeLinkWithAI(link.url, link.title, link.description);
                return {
                    ...link,
                    category: result.category,
                    aiClassification: result.aiClassification,
                    updatedAt: new Date().toISOString()
                };
            } catch (error) {
                console.warn(`Failed to categorize link ${link.url}:`, error);
                return {
                    ...link,
                    updatedAt: new Date().toISOString()
                };
            }
        }));

        // Save updated links
        await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
        console.log(`Successfully migrated ${updatedLinks.length} links`);

        // Log categorization summary
        const categorySummary = updatedLinks.reduce((acc, link) => {
            const categoryName = link.category?.name || 'Unknown';
            acc[categoryName] = (acc[categoryName] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        console.log('Migration summary:', categorySummary);

    } catch (error) {
        console.error('Error during link migration:', error);
        throw error;
    }
}

/**
 * Backup existing links before migration
 */
export async function backupLinks(): Promise<void> {
    try {
        const fileUri = FileSystem.documentDirectory + 'links.json';
        const backupUri = FileSystem.documentDirectory + `links_backup_${Date.now()}.json`;
        
        const fileInfo = await FileSystem.getInfoAsync(fileUri);
        if (!fileInfo.exists) {
            console.log('No links file to backup');
            return;
        }

        await FileSystem.copyAsync({
            from: fileUri,
            to: backupUri
        });

        console.log(`Links backed up to: ${backupUri}`);
    } catch (error) {
        console.error('Error backing up links:', error);
        throw error;
    }
}

/**
 * Get categorization statistics for existing links
 */
export async function getCategoryStats(): Promise<Record<string, number>> {
    try {
        const fileUri = FileSystem.documentDirectory + 'links.json';
        
        const fileInfo = await FileSystem.getInfoAsync(fileUri);
        if (!fileInfo.exists) {
            return {};
        }

        const fileContent = await FileSystem.readAsStringAsync(fileUri);
        const links: Link[] = JSON.parse(fileContent);

        return links.reduce((acc, link) => {
            const categoryName = link.category?.name || 'Uncategorized';
            acc[categoryName] = (acc[categoryName] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

    } catch (error) {
        console.error('Error getting category stats:', error);
        return {};
    }
}
