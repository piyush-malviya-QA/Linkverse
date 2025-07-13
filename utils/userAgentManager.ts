import topUserAgents from 'top-user-agents';

/**
 * User Agent Manager for rotating user agents in HTTP requests
 * Uses the top-user-agents package to maintain fresh, realistic user agents
 */
class UserAgentManager {
  private userAgents: string[];
  private currentIndex: number = 0;

  constructor() {
    // Get the latest user agents from the package
    this.userAgents = topUserAgents;
    // Start with a random index to avoid predictable patterns
    this.currentIndex = Math.floor(Math.random() * this.userAgents.length);
  }

  /**
   * Get the next user agent in rotation
   */
  getNext(): string {
    const userAgent = this.userAgents[this.currentIndex];
    this.currentIndex = (this.currentIndex + 1) % this.userAgents.length;
    return userAgent;
  }

  /**
   * Get a random user agent
   */
  getRandom(): string {
    const randomIndex = Math.floor(Math.random() * this.userAgents.length);
    return this.userAgents[randomIndex];
  }

  /**
   * Get the current user agent without advancing the rotation
   */
  getCurrent(): string {
    return this.userAgents[this.currentIndex];
  }

  /**
   * Get all available user agents
   */
  getAll(): string[] {
    return [...this.userAgents];
  }

  /**
   * Get the total count of available user agents
   */
  getCount(): number {
    return this.userAgents.length;
  }

  /**
   * Reset the rotation to a random starting point
   */
  reset(): void {
    this.currentIndex = Math.floor(Math.random() * this.userAgents.length);
  }
}

// Create a singleton instance for the app
export const userAgentManager = new UserAgentManager();

// Export the class for testing or custom instances
export { UserAgentManager };

// Helper function to get headers with rotating user agent
export const getHeadersWithUserAgent = (additionalHeaders: Record<string, string> = {}): Record<string, string> => {
  return {
    'User-Agent': userAgentManager.getNext(),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate, br',
    'DNT': '1',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    ...additionalHeaders,
  };
};