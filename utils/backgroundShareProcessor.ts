import { Platform } from 'react-native';
import { notificationManager } from './notificationManager';
import { shareQueue } from './shareQueue';

// Conditional imports to handle missing packages gracefully
let TaskManager: any = null;
let BackgroundFetch: any = null;

try {
  TaskManager = require('expo-task-manager');
} catch (error) {
  console.warn('expo-task-manager not available. Background tasks will be disabled.');
}

try {
  BackgroundFetch = require('expo-background-fetch');
} catch (error) {
  console.warn('expo-background-fetch not available. Background processing will be disabled.');
}

// Temporarily disable background processing to avoid registration issues
const DISABLE_BACKGROUND_PROCESSING = true;

const BACKGROUND_SHARE_TASK = 'background-share-task';

// Function to define the background task
function defineBackgroundTask() {
  if (!TaskManager) {
    console.warn('TaskManager not available, skipping task definition');
    return false;
  }

  try {
    TaskManager.defineTask(BACKGROUND_SHARE_TASK, async () => {
      try {
        console.log('Background share task running...');
        
        // Check if there are items in the queue to process
        const queueStatus = shareQueue.getQueueStatus();
        
        if (queueStatus.pending > 0) {
          console.log(`Processing ${queueStatus.pending} pending shares in background`);
          
          // The queue will automatically process pending items
          // We just need to ensure the notification manager is initialized
          await notificationManager.initialize();
          
          return BackgroundFetch?.BackgroundFetchResult?.NewData || 'newData';
        }
        
        return BackgroundFetch?.BackgroundFetchResult?.NoData || 'noData';
      } catch (error) {
        console.error('Background task error:', error);
        return BackgroundFetch?.BackgroundFetchResult?.Failed || 'failed';
      }
    });
    
    console.log('Background task defined successfully');
    return true;
  } catch (error) {
    console.error('Error defining background task:', error);
    return false;
  }
}

export class BackgroundShareProcessor {
  private static instance: BackgroundShareProcessor;
  private isRegistered = false;
  private isAvailable = false;

  static getInstance(): BackgroundShareProcessor {
    if (!BackgroundShareProcessor.instance) {
      BackgroundShareProcessor.instance = new BackgroundShareProcessor();
    }
    return BackgroundShareProcessor.instance;
  }

  constructor() {
    this.isAvailable = !!(TaskManager && BackgroundFetch && Platform.OS !== 'web' && !DISABLE_BACKGROUND_PROCESSING);
  }

  async initialize(): Promise<boolean> {
    try {
      // Initialize notification manager first
      await notificationManager.initialize();

      // Define the background task first
      if (this.isAvailable) {
        const taskDefined = defineBackgroundTask();
        if (!taskDefined) {
          console.warn('Failed to define background task, background processing will be disabled');
          this.isAvailable = false;
          return true;
        }
      }

      // Register background task if available and not already registered
      if (this.isAvailable && !this.isRegistered) {
        await this.registerBackgroundTask();
      }

      return true;
    } catch (error) {
      console.error('Error initializing background share processor:', error);
      return false;
    }
  }

  private async registerBackgroundTask(): Promise<void> {
    if (!this.isAvailable || !BackgroundFetch) {
      console.log('Background fetch not available, skipping registration');
      return;
    }

    try {
      // Check if background fetch is available
      const status = await BackgroundFetch.getStatusAsync();
      
      if (status === BackgroundFetch.BackgroundFetchStatus.Restricted || 
          status === BackgroundFetch.BackgroundFetchStatus.Denied) {
        console.log('Background fetch is restricted or denied');
        return;
      }

      // Register the background task
      await BackgroundFetch.registerTaskAsync(BACKGROUND_SHARE_TASK, {
        minimumInterval: 15000, // 15 seconds minimum interval
        stopOnTerminate: false, // Continue running when app is terminated
        startOnBoot: true, // Start when device boots
      });

      this.isRegistered = true;
      console.log('Background share task registered successfully');
    } catch (error) {
      console.error('Error registering background task:', error);
    }
  }

  async unregisterBackgroundTask(): Promise<void> {
    if (!this.isAvailable || !BackgroundFetch) {
      return;
    }

    try {
      await BackgroundFetch.unregisterTaskAsync(BACKGROUND_SHARE_TASK);
      this.isRegistered = false;
      console.log('Background share task unregistered');
    } catch (error) {
      console.error('Error unregistering background task:', error);
    }
  }

  async processShareInBackground(sharedText: string): Promise<string | null> {
    try {
      // Add to queue for background processing
      const queueId = await shareQueue.addToQueue(sharedText);
      
      if (queueId) {
        // If background processing is available, let it handle the queue
        if (this.isRegistered) {
          console.log('Share added to background queue:', queueId);
          return queueId;
        }
      }
      
      return queueId;
    } catch (error) {
      console.error('Error processing share in background:', error);
      return null;
    }
  }

  async getBackgroundFetchStatus(): Promise<string> {
    if (!this.isAvailable || !BackgroundFetch) {
      return 'unavailable';
    }

    try {
      const status = await BackgroundFetch.getStatusAsync();
      
      // Map status to string for compatibility
      switch (status) {
        case BackgroundFetch.BackgroundFetchStatus.Available:
          return 'available';
        case BackgroundFetch.BackgroundFetchStatus.Denied:
          return 'denied';
        case BackgroundFetch.BackgroundFetchStatus.Restricted:
          return 'restricted';
        default:
          return 'unknown';
      }
    } catch (error) {
      console.error('Error getting background fetch status:', error);
      return 'error';
    }
  }

  isBackgroundProcessingAvailable(): boolean {
    return this.isAvailable && this.isRegistered;
  }

  async checkTaskRegistration(): Promise<boolean> {
    if (!this.isAvailable || !TaskManager) {
      return false;
    }

    try {
      const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SHARE_TASK);
      this.isRegistered = isRegistered;
      return isRegistered;
    } catch (error) {
      console.error('Error checking task registration:', error);
      return false;
    }
  }

  // Method to handle immediate processing when app is in foreground
  async processShareImmediate(sharedText: string): Promise<string | null> {
    try {
      // For immediate processing, we still use the queue but it will process right away
      return await shareQueue.addToQueue(sharedText);
    } catch (error) {
      console.error('Error processing share immediately:', error);
      return null;
    }
  }

  // Get queue statistics for monitoring
  getQueueStats() {
    return {
      status: shareQueue.getQueueStatus(),
      length: shareQueue.getQueueLength(),
      isBackgroundAvailable: this.isBackgroundProcessingAvailable(),
      isTaskRegistered: this.isRegistered,
      isSystemAvailable: this.isAvailable,
    };
  }
}

export const backgroundShareProcessor = BackgroundShareProcessor.getInstance();

// Helper function to determine the best processing strategy
export async function determineProcessingStrategy(): Promise<'background' | 'foreground' | 'lightweight'> {
  const processor = BackgroundShareProcessor.getInstance();
  
  // Check if background processing is available
  if (processor.isBackgroundProcessingAvailable()) {
    const status = await processor.getBackgroundFetchStatus();
    
    if (status === 'available') {
      return 'background';
    }
  }
  
  // Check if we should use lightweight processing (when app is backgrounded)
  // This would be determined by app state, but for now we'll default to foreground
  return 'foreground';
}

// Export task name for external use
export { BACKGROUND_SHARE_TASK };

