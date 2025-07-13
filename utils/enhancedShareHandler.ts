import { AppState, AppStateStatus, Platform } from 'react-native';
import { notificationManager } from './notificationManager';
import { extractUrlFromText, isValidUrl } from './shareHandler';
import { shareQueue } from './shareQueue';

// Import background processor with error handling
let backgroundShareProcessor: any = null;
let determineProcessingStrategy: any = null;

try {
  const backgroundModule = require('./backgroundShareProcessor');
  backgroundShareProcessor = backgroundModule.backgroundShareProcessor;
  determineProcessingStrategy = backgroundModule.determineProcessingStrategy;
} catch (error) {
  console.warn('Background share processor not available:', error instanceof Error ? error.message : 'Unknown error');
  
  // Create fallback functions
  backgroundShareProcessor = {
    initialize: async () => true,
    isBackgroundProcessingAvailable: () => false,
    processShareInBackground: async (text: string) => await shareQueue.addToQueue(text),
    processShareImmediate: async (text: string) => await shareQueue.addToQueue(text),
    getQueueStats: () => ({ status: shareQueue.getQueueStatus(), length: shareQueue.getQueueLength(), isBackgroundAvailable: false, isTaskRegistered: false, isSystemAvailable: false }),
    unregisterBackgroundTask: async () => {}
  };
  
  determineProcessingStrategy = async () => 'foreground';
}

export interface ShareProcessingResult {
  success: boolean;
  queueId?: string;
  strategy: 'background' | 'foreground' | 'lightweight';
  message: string;
}

export class EnhancedShareHandler {
  private static instance: EnhancedShareHandler;
  private appState: AppStateStatus = AppState.currentState;
  private isInitialized = false;
  private appStateSubscription: any = null;

  static getInstance(): EnhancedShareHandler {
    if (!EnhancedShareHandler.instance) {
      EnhancedShareHandler.instance = new EnhancedShareHandler();
    }
    return EnhancedShareHandler.instance;
  }

  async initialize(): Promise<boolean> {
    if (this.isInitialized) return true;

    try {
      // Initialize all components
      await notificationManager.initialize();
      await backgroundShareProcessor.initialize();

      // Listen to app state changes
      this.appStateSubscription = AppState.addEventListener('change', this.handleAppStateChange);

      // Set up notification listeners
      this.setupNotificationListeners();

      this.isInitialized = true;
      console.log('Enhanced share handler initialized successfully');
      return true;
    } catch (error) {
      console.error('Error initializing enhanced share handler:', error);
      return false;
    }
  }

  private handleAppStateChange = (nextAppState: AppStateStatus) => {
    console.log('App state changed from', this.appState, 'to', nextAppState);
    this.appState = nextAppState;
  };

  private setupNotificationListeners(): void {
    // Handle notification taps
    notificationManager.addNotificationResponseListener((response) => {
      const data = response.notification.request.content.data;
      console.log('Notification tapped:', data);

      // Handle different notification actions
      if (data.action === 'error' && data.url) {
        // Retry failed link processing
        this.processShare(data.url as string);
      } else if (data.action === 'success' && data.linkId) {
        // Navigate to the saved link (this would need router integration)
        console.log('Navigate to link:', data.linkId);
      }
    });

    // Handle notifications received while app is in foreground
    notificationManager.addNotificationReceivedListener((notification) => {
      console.log('Notification received in foreground:', notification);
    });
  }

  async processShare(sharedContent: string): Promise<ShareProcessingResult> {
    try {
      // Validate shared content
      if (!sharedContent || typeof sharedContent !== 'string') {
        return {
          success: false,
          strategy: 'foreground',
          message: 'Invalid shared content'
        };
      }

      // Extract URL
      let url = extractUrlFromText(sharedContent);
      if (!url && isValidUrl(sharedContent)) {
        url = sharedContent;
      }

      if (!url || !isValidUrl(url)) {
        return {
          success: false,
          strategy: 'foreground',
          message: 'No valid URL found in shared content'
        };
      }

      // Determine processing strategy based on app state and capabilities
      const strategy = await this.determineOptimalStrategy();

      console.log(`Processing share with strategy: ${strategy}`);

      let queueId: string | null = null;

      switch (strategy) {
        case 'background':
          queueId = await this.processInBackground(sharedContent);
          break;
        
        case 'foreground':
          queueId = await this.processInForeground(sharedContent);
          break;
        
        case 'lightweight':
          queueId = await this.processLightweight(sharedContent);
          break;
      }

      if (queueId) {
        return {
          success: true,
          queueId,
          strategy,
          message: `Link queued for ${strategy} processing`
        };
      } else {
        return {
          success: false,
          strategy,
          message: 'Failed to queue link for processing'
        };
      }

    } catch (error) {
      console.error('Error processing share:', error);
      return {
        success: false,
        strategy: 'foreground',
        message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  private async determineOptimalStrategy(): Promise<'background' | 'foreground' | 'lightweight'> {
    // If app is in background and background processing is available
    if (this.appState === 'background' || this.appState === 'inactive') {
      if (backgroundShareProcessor.isBackgroundProcessingAvailable()) {
        return 'background';
      } else {
        return 'lightweight';
      }
    }

    // If app is in foreground, check if background processing is still preferred
    const strategy = await determineProcessingStrategy();
    
    // For foreground processing, we might still want to use background if available
    // to avoid blocking the UI
    if (strategy === 'background' && backgroundShareProcessor.isBackgroundProcessingAvailable()) {
      return 'background';
    }

    return 'foreground';
  }

  private async processInBackground(sharedContent: string): Promise<string | null> {
    try {
      console.log('Processing share in background');
      return await backgroundShareProcessor.processShareInBackground(sharedContent);
    } catch (error) {
      console.error('Background processing failed:', error);
      // Fallback to foreground processing
      return await this.processInForeground(sharedContent);
    }
  }

  private async processInForeground(sharedContent: string): Promise<string | null> {
    try {
      console.log('Processing share in foreground');
      return await backgroundShareProcessor.processShareImmediate(sharedContent);
    } catch (error) {
      console.error('Foreground processing failed:', error);
      return null;
    }
  }

  private async processLightweight(sharedContent: string): Promise<string | null> {
    try {
      console.log('Processing share with lightweight handler');
      
      // For lightweight processing, we add to queue but show minimal notifications
      const queueId = await shareQueue.addToQueue(sharedContent);
      
      if (queueId) {
        // Show a simple notification that processing will happen
        const url = extractUrlFromText(sharedContent) || sharedContent;
        await notificationManager.showProcessingNotification(url);
      }
      
      return queueId;
    } catch (error) {
      console.error('Lightweight processing failed:', error);
      return null;
    }
  }

  // Method to handle multiple shares at once
  async processMultipleShares(sharedContents: string[]): Promise<ShareProcessingResult[]> {
    const results: ShareProcessingResult[] = [];

    // Show queued notification for multiple shares
    if (sharedContents.length > 1) {
      await notificationManager.showQueuedNotification(sharedContents.length);
    }

    // Process each share
    for (const content of sharedContents) {
      const result = await this.processShare(content);
      results.push(result);
      
      // Add small delay between processing multiple shares
      if (sharedContents.length > 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    return results;
  }

  // Get current processing statistics
  getProcessingStats() {
    return {
      queue: shareQueue.getQueueStatus(),
      background: backgroundShareProcessor.getQueueStats(),
      appState: this.appState,
      isInitialized: this.isInitialized,
    };
  }

  // Method to retry failed shares
  async retryFailedShares(): Promise<number> {
    const stats = shareQueue.getQueueStatus();
    console.log(`Retrying ${stats.failed} failed shares`);
    
    // This would need to be implemented in the queue to retry failed items
    // For now, just return the count
    return stats.failed;
  }

  // Cleanup method
  async cleanup(): Promise<void> {
    try {
      this.appStateSubscription?.remove();
      await backgroundShareProcessor.unregisterBackgroundTask();
      shareQueue.clearQueue();
      await notificationManager.dismissAllNotifications();
      
      this.isInitialized = false;
      console.log('Enhanced share handler cleaned up');
    } catch (error) {
      console.error('Error during cleanup:', error);
    }
  }
}

export const enhancedShareHandler = EnhancedShareHandler.getInstance();

// Utility function to check if enhanced sharing is supported
export function isEnhancedSharingSupported(): boolean {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

// Utility function to get recommended processing strategy
export async function getRecommendedStrategy(): Promise<{
  strategy: 'background' | 'foreground' | 'lightweight';
  reason: string;
}> {
  const strategy = await determineProcessingStrategy();
  
  const reasons: Record<string, string> = {
    background: 'Background processing available - provides best user experience',
    foreground: 'Foreground processing - immediate feedback with UI',
    lightweight: 'Lightweight processing - minimal UI interruption'
  };

  return {
    strategy,
    reason: reasons[strategy] || 'Unknown processing strategy'
  };
}