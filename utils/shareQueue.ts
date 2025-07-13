import * as FileSystem from 'expo-file-system';
import { notificationManager } from './notificationManager';
import { extractUrlFromText, isValidUrl } from './shareHandler';
import { getHeadersWithUserAgent } from './userAgentManager';

export interface QueuedShare {
  id: string;
  url: string;
  originalText?: string;
  timestamp: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  notificationId?: string;
  retryCount: number;
  maxRetries: number;
}

export interface ProcessedLink {
  id: string;
  url: string;
  title: string;
  description: string;
  creator: string;
  category: any;
  collection: any;
  tags: string[];
  notes: string;
  image?: string;
  favicon?: string;
  domain?: string;
  dateAdded: string;
}

const categories = [
  { id: '1', name: 'Video', icon: '🎥' },
  { id: '2', name: 'Development', icon: '💻' },
  { id: '3', name: 'News', icon: '📰' },
  { id: '4', name: 'Design', icon: '🎨' },
  { id: '5', name: 'Business', icon: '💼' },
  { id: '6', name: 'Education', icon: '📚' },
  { id: '7', name: 'Entertainment', icon: '🎭' },
  { id: '8', name: 'Health', icon: '🏥' },
  { id: '9', name: 'Technology', icon: '⚡' },
  { id: '10', name: 'Other', icon: '📌' },
];

export class ShareQueue {
  private static instance: ShareQueue;
  private queue: QueuedShare[] = [];
  private isProcessing = false;
  private processingDelay = 1000; // 1 second between processing items

  static getInstance(): ShareQueue {
    if (!ShareQueue.instance) {
      ShareQueue.instance = new ShareQueue();
    }
    return ShareQueue.instance;
  }

  async addToQueue(text: string): Promise<string | null> {
    try {
      // Extract URL from text
      let url = extractUrlFromText(text);
      if (!url && isValidUrl(text)) {
        url = text;
      }

      if (!url || !isValidUrl(url)) {
        console.error('No valid URL found in shared content:', text);
        return null;
      }

      // Check if URL is already in queue or recently processed
      const existingItem = this.queue.find(item => item.url === url);
      if (existingItem) {
        console.log('URL already in queue:', url);
        return existingItem.id;
      }

      // Create queue item
      const queueItem: QueuedShare = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        url,
        originalText: text,
        timestamp: Date.now(),
        status: 'pending',
        retryCount: 0,
        maxRetries: 3,
      };

      // Add to queue
      this.queue.push(queueItem);

      // Show notification for queued item
      const queuePosition = this.queue.filter(item => item.status === 'pending').length;
      const notificationId = await notificationManager.showProcessingNotification(url, queuePosition);
      if (notificationId) {
        queueItem.notificationId = notificationId;
      }

      // Start processing if not already processing
      if (!this.isProcessing) {
        this.startProcessing();
      }

      return queueItem.id;
    } catch (error) {
      console.error('Error adding to share queue:', error);
      return null;
    }
  }

  private async startProcessing(): Promise<void> {
    if (this.isProcessing) return;
    
    this.isProcessing = true;

    try {
      while (this.queue.length > 0) {
        const pendingItems = this.queue.filter(item => item.status === 'pending');
        if (pendingItems.length === 0) break;

        const currentItem = pendingItems[0];
        await this.processQueueItem(currentItem);

        // Add delay between processing items to avoid overwhelming APIs
        if (pendingItems.length > 1) {
          await new Promise(resolve => setTimeout(resolve, this.processingDelay));
        }
      }
    } catch (error) {
      console.error('Error in queue processing:', error);
    } finally {
      this.isProcessing = false;
      
      // Clean up completed and failed items after some time
      setTimeout(() => {
        this.cleanupQueue();
      }, 30000); // Clean up after 30 seconds
    }
  }

  private async processQueueItem(item: QueuedShare): Promise<void> {
    try {
      item.status = 'processing';

      // Update notification to show processing
      if (item.notificationId) {
        await notificationManager.updateNotification(
          item.notificationId,
          'LinkVerse - Processing Link',
          `Processing link from ${new URL(item.url).hostname}...`,
          { url: item.url, action: 'processing' }
        );
      }

      // Fetch preview data
      const previewData = await this.fetchPreviewData(item.url);
      
      // Auto-categorize
      const category = this.getAutoCategory(previewData.domain, previewData.title);
      
      // Save link
      const savedLink = await this.saveLink(item.url, previewData, category);
      
      if (savedLink) {
        item.status = 'completed';
        
        // Show success notification
        if (item.notificationId) {
          await notificationManager.dismissNotification(item.notificationId);
        }
        
        await notificationManager.showSuccessNotification(
          savedLink.title,
          savedLink.domain || 'Unknown',
          savedLink.id,
          category.name
        );
      } else {
        throw new Error('Failed to save link');
      }
    } catch (error) {
      console.error('Error processing queue item:', error);
      
      item.retryCount++;
      
      if (item.retryCount < item.maxRetries) {
        item.status = 'pending'; // Retry
        console.log(`Retrying item ${item.id}, attempt ${item.retryCount + 1}`);
      } else {
        item.status = 'failed';
        
        // Show error notification
        if (item.notificationId) {
          await notificationManager.dismissNotification(item.notificationId);
        }
        
        await notificationManager.showErrorNotification(
          item.url,
          error instanceof Error ? error.message : 'Unknown error'
        );
      }
    }
  }

  private async fetchPreviewData(url: string): Promise<any> {
    try {
      const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(url)}`;
      
      const headers = getHeadersWithUserAgent({
        'Accept': 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
      });
      
      const response = await fetch(apiUrl, {
        method: 'GET',
        headers,
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const { data } = await response.json();

      const extractedDomain = data.publisher || new URL(url).hostname || '';
      const faviconUrl = data.logo?.url || (extractedDomain ? `https://www.google.com/s2/favicons?domain=${extractedDomain}` : '');
      
      return {
        favicon: faviconUrl && faviconUrl.trim() !== '' ? faviconUrl : '',
        domain: extractedDomain,
        title: data.title || 'Shared Link',
        description: data.description || 'Link shared from another app',
        image: data.image,
      };
    } catch (error) {
      console.error('Error fetching preview data:', error);
      
      // Return fallback data
      try {
        return {
          favicon: '',
          domain: new URL(url).hostname,
          title: 'Shared Link',
          description: 'Link shared from another app',
        };
      } catch {
        return {
          favicon: '',
          domain: 'Unknown',
          title: 'Shared Link',
          description: 'Unable to process link',
        };
      }
    }
  }

  private getAutoCategory(domain: string, title: string) {
    const domainLower = domain.toLowerCase();
    const titleLower = title?.toLowerCase() || '';

    if (domainLower.includes('youtube') || domainLower.includes('vimeo') || domainLower.includes('twitch')) {
      return categories[0]; // Video
    }
    if (domainLower.includes('github') || domainLower.includes('stackoverflow') || titleLower.includes('code')) {
      return categories[1]; // Development
    }
    if (domainLower.includes('news') || domainLower.includes('bbc') || domainLower.includes('cnn')) {
      return categories[2]; // News
    }
    if (domainLower.includes('dribbble') || domainLower.includes('behance') || titleLower.includes('design')) {
      return categories[3]; // Design
    }
    if (domainLower.includes('linkedin') || titleLower.includes('business')) {
      return categories[4]; // Business
    }
    if (domainLower.includes('coursera') || domainLower.includes('udemy') || titleLower.includes('learn')) {
      return categories[5]; // Education
    }
    if (domainLower.includes('netflix') || domainLower.includes('spotify') || titleLower.includes('entertainment')) {
      return categories[6]; // Entertainment
    }
    if (titleLower.includes('health') || titleLower.includes('medical')) {
      return categories[7]; // Health
    }
    if (titleLower.includes('tech') || titleLower.includes('technology')) {
      return categories[8]; // Technology
    }
    
    return categories[9]; // Other (default)
  }

  private async saveLink(url: string, preview: any, category: any): Promise<ProcessedLink | null> {
    try {
      const newLink: ProcessedLink = {
        id: Date.now().toString(),
        url,
        title: preview?.title || 'Shared Link',
        description: preview?.description || 'Link shared from another app',
        creator: '',
        category,
        collection: null,
        tags: ['shared', 'background-processed'],
        notes: 'Auto-saved from share queue',
        image: preview?.image?.url,
        favicon: preview?.favicon,
        domain: preview?.domain,
        dateAdded: new Date().toISOString(),
      };

      const fileUri = FileSystem.documentDirectory + 'links.json';
      let links = [];
      
      try {
        const fileContent = await FileSystem.readAsStringAsync(fileUri);
        links = JSON.parse(fileContent);
      } catch (e) {
        // File doesn't exist yet, which is fine
      }
      
      links.unshift(newLink); // Add to beginning of array
      await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(links, null, 2));
      
      return newLink;
    } catch (error) {
      console.error('Failed to save link:', error);
      return null;
    }
  }

  private cleanupQueue(): void {
    // Remove completed and failed items older than 5 minutes
    const fiveMinutesAgo = Date.now() - (5 * 60 * 1000);
    this.queue = this.queue.filter(item => {
      if ((item.status === 'completed' || item.status === 'failed') && item.timestamp < fiveMinutesAgo) {
        return false;
      }
      return true;
    });
  }

  // Public methods for monitoring
  getQueueStatus(): { pending: number; processing: number; completed: number; failed: number } {
    return {
      pending: this.queue.filter(item => item.status === 'pending').length,
      processing: this.queue.filter(item => item.status === 'processing').length,
      completed: this.queue.filter(item => item.status === 'completed').length,
      failed: this.queue.filter(item => item.status === 'failed').length,
    };
  }

  getQueueLength(): number {
    return this.queue.filter(item => item.status === 'pending' || item.status === 'processing').length;
  }

  clearQueue(): void {
    this.queue = [];
    this.isProcessing = false;
  }
}

export const shareQueue = ShareQueue.getInstance();