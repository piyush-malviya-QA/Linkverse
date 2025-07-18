export interface Category {
    id: string;
    name: string;
    icon: string;
    keywords?: string[];
    domains?: string[];
    urlPatterns?: RegExp[];
}

export interface AIClassification {
    category: string;
    subcategory: string;
    platform: string;
}

export interface EnhancedLink {
    id: string;
    url: string;
    title?: string;
    description?: string;
    category: Category;
    aiClassification?: AIClassification;
    isAnalyzing?: boolean;
    timestamp: number;
}

// Predefined categories with smart detection patterns
export const CATEGORIES: Category[] = [
    {
        id: 'social',
        name: 'Social Media',
        icon: 'users',
        domains: [
            'facebook.com', 'instagram.com', 'twitter.com', 'x.com', 'linkedin.com',
            'tiktok.com', 'snapchat.com', 'reddit.com', 'discord.com', 'telegram.org',
            'whatsapp.com', 'pinterest.com', 'tumblr.com', 'mastodon.social'
        ],
        keywords: ['social', 'community', 'followers', 'posts', 'reel']
    },
    {
        id: 'tech',
        name: 'Technology',
        icon: 'computer',
        domains: [
            'github.com', 'stackoverflow.com', 'dev.to', 'medium.com', 'techcrunch.com',
            'hacker-news.firebaseapp.com', 'news.ycombinator.com', 'vercel.com',
            'netlify.com', 'aws.amazon.com', 'cloud.google.com', 'azure.microsoft.com'
        ],
        keywords: [
            'programming', 'code', 'development', 'software', 'tech', 'api',
            'framework', 'library', 'tutorial', 'documentation', 'guide'
        ]
    },
    {
        id: 'news',
        name: 'News',
        icon: 'newspaper',
        domains: [
            'cnn.com', 'bbc.com', 'reuters.com', 'ap.org', 'npr.org',
            'nytimes.com', 'washingtonpost.com', 'theguardian.com', 'wsj.com'
        ],
        keywords: ['news', 'breaking', 'update', 'report', 'journalist', 'article']
    },
    {
        id: 'education',
        name: 'Education',
        icon: 'book',
        domains: [
            'coursera.org', 'udemy.com', 'edx.org', 'khanacademy.org',
            'udacity.com', 'pluralsight.com', 'lynda.com', 'skillshare.com',
            'ted.com'
        ],
        keywords: [
            'course', 'tutorial', 'learn', 'education', 'lesson', 'training',
            'certification', 'study', 'university', 'college'
        ]
    },
    {
        id: 'entertainment',
        name: 'Entertainment',
        icon: 'film',
        domains: [
            'netflix.com', 'youtube.com', 'twitch.tv', 'spotify.com',
            'apple.com', 'disney.com', 'hulu.com', 'amazon.com',
            'imdb.com', 'rottentomatoes.com'
        ],
        keywords: [
            'movie', 'music', 'game', 'entertainment', 'stream', 'video',
            'podcast', 'show', 'series', 'album', 'shorts', 'watch'
        ]
    },
    {
        id: 'business',
        name: 'Business',
        icon: 'briefcase',
        domains: [
            'bloomberg.com', 'forbes.com', 'businessinsider.com', 'ft.com',
            'marketwatch.com', 'cnbc.com', 'fortune.com'
        ],
        keywords: [
            'business', 'finance', 'startup', 'entrepreneur', 'market',
            'investment', 'stock', 'company', 'corporate'
        ]
    },
    {
        id: 'design',
        name: 'Design',
        icon: 'palette',
        domains: [
            'dribbble.com', 'behance.net', 'figma.com', 'adobe.com',
            'canva.com', 'unsplash.com', 'pexels.com'
        ],
        keywords: [
            'design', 'ui', 'ux', 'graphic', 'creative', 'art',
            'color', 'typography', 'layout', 'visual'
        ]
    },
    {
        id: 'shopping',
        name: 'Shopping',
        icon: 'shopping-cart',
        domains: [
            'amazon.com', 'ebay.com', 'etsy.com', 'shopify.com',
            'alibaba.com', 'walmart.com', 'target.com'
        ],
        keywords: [
            'shop', 'buy', 'purchase', 'store', 'retail', 'product',
            'price', 'deal', 'discount', 'sale'
        ]
    },
    {
        id: 'tools',
        name: 'Tools & Utilities',
        icon: 'tool',
        domains: [
            'notion.so', 'airtable.com', 'trello.com', 'slack.com',
            'zoom.us', 'calendly.com', 'mailchimp.com'
        ],
        keywords: [
            'tool', 'utility', 'productivity', 'workflow', 'automation',
            'calendar', 'task', 'project', 'management'
        ]
    },
    {
        id: 'reference',
        name: 'Reference',
        icon: 'book-open',
        domains: [
            'wikipedia.org', 'google.com', 'duckduckgo.com',
            'dictionary.com', 'thesaurus.com'
        ],
        keywords: [
            'reference', 'wiki', 'encyclopedia', 'dictionary', 'search',
            'definition', 'information', 'research'
        ]
    },
    {
        id: 'general',
        name: 'General',
        icon: 'category',
        keywords: [],
        domains: []
    }
];

// AI Classification Service
class AIClassificationService {
    private static instance: AIClassificationService;
    private readonly apiKey = "AIzaSyAXt0jS-cMfsu3bMebCc6tTRyMyL4Lz0lM";
    private readonly baseUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite-preview-06-17:generateContent";
    private classificationCache = new Map<string, AIClassification>();
    private pendingRequests = new Map<string, Promise<AIClassification>>();

    static getInstance(): AIClassificationService {
        if (!AIClassificationService.instance) {
            AIClassificationService.instance = new AIClassificationService();
        }
        return AIClassificationService.instance;
    }

    private extractDomainInfo(url: string) {
        try {
            const urlObj = new URL(url.startsWith('http') ? url : `https://${url}`);
            let domain = urlObj.hostname.toLowerCase();
            const path = urlObj.pathname;
            const queryParams = new URLSearchParams(urlObj.search);

            // Remove www. prefix if present
            if (domain.startsWith('www.')) {
                domain = domain.substring(4);
            }

            // Get first path part
            let firstPathPart = "";
            if (path && path !== "/") {
                const pathParts = path.split('/').filter(p => p);
                if (pathParts.length > 0) {
                    firstPathPart = pathParts[0];
                }
            }

            return {
                domain,
                firstPathPart,
                queryParams: Array.from(queryParams.keys()),
                fullUrl: url
            };
        } catch {
            return {
                domain: url,
                firstPathPart: '',
                queryParams: [],
                fullUrl: url
            };
        }
    }

    private extractJsonFromResponse(text: string): string {
        // Remove markdown code blocks if present
        if (text.includes('```json')) {
            const match = text.match(/```json\s*(.*?)\s*```/s);
            if (match) return match[1].trim();
        } else if (text.includes('```')) {
            const match = text.match(/```\s*(.*?)\s*```/s);
            if (match) return match[1].trim();
        }

        // Look for JSON-like content between { and }
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start !== -1 && end !== -1 && end > start) {
            return text.substring(start, end + 1);
        }

        return text.trim();
    }

    async classifyUrl(url: string, title?: string, description?: string): Promise<AIClassification> {
        const cacheKey = `${url}_${title || ''}_${description || ''}`;
        
        // Check cache first
        if (this.classificationCache.has(cacheKey)) {
            return this.classificationCache.get(cacheKey)!;
        }

        // Check if request is already pending
        if (this.pendingRequests.has(cacheKey)) {
            return this.pendingRequests.get(cacheKey)!;
        }

        const classificationPromise = this.performClassification(url, title, description);
        this.pendingRequests.set(cacheKey, classificationPromise);

        try {
            const result = await classificationPromise;
            this.classificationCache.set(cacheKey, result);
            return result;
        } finally {
            this.pendingRequests.delete(cacheKey);
        }
    }

    private async performClassification(url: string, title?: string, description?: string): Promise<AIClassification> {
        const urlInfo = this.extractDomainInfo(url);
        
        const headers = {
            'Content-Type': 'application/json',
            'X-goog-api-key': this.apiKey
        };

        const contextText = [title, description].filter(Boolean).join(' ');
        
        const prompt = `Given a URL with optional title and description, classify it accurately.

URL: ${urlInfo.fullUrl}
Title: ${title || 'N/A'}
Description: ${description || 'N/A'}

Analysis breakdown:
- Domain: ${urlInfo.domain} (HIGH PRIORITY)
- First path part: ${urlInfo.firstPathPart || 'N/A'} (MEDIUM PRIORITY)
- Query params: ${urlInfo.queryParams.join(', ') || 'N/A'} (LOW PRIORITY)
- Context: ${contextText || 'N/A'}

Return category, subcategory, and platform in JSON format exactly like this:
{
  "category": "main category",
  "subcategory": "specific subcategory", 
  "platform": "platform name or region"
}

Categories should be one of: Entertainment, E-commerce, Technology, Social Media, News, Finance, Education, Health, Government, Sports, Travel, Food, Fashion, Real Estate, Gaming, Business, or Other.

Focus primarily on the domain, then consider context from title/description and path. Return ONLY the JSON object.`;

        const payload = {
            contents: [{
                parts: [{
                    text: prompt
                }]
            }]
        };

        try {
            const response = await fetch(this.baseUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify(payload)
            });

            if (response.ok) {
                const result = await response.json();
                
                if (result.candidates?.[0]?.content?.parts?.[0]?.text) {
                    const generatedText = result.candidates[0].content.parts[0].text.trim();
                    
                    try {
                        const jsonText = this.extractJsonFromResponse(generatedText);
                        const classification = JSON.parse(jsonText);
                        
                        return {
                            category: classification.category || 'Other',
                            subcategory: classification.subcategory || 'Unknown',
                            platform: classification.platform || 'Unknown'
                        };
                    } catch (parseError) {
                        console.warn('AI JSON parsing failed:', parseError);
                        return this.getFallbackClassification();
                    }
                }
            }
            
            return this.getFallbackClassification();
        } catch {
            console.warn('AI classification failed');
            return this.getFallbackClassification();
        }
    }

    private getFallbackClassification(): AIClassification {
        return {
            category: 'Other',
            subcategory: 'Unknown',
            platform: 'Unknown'
        };
    }

    // Batch classification for multiple URLs
    async classifyUrls(urls: { url: string; title?: string; description?: string }[]): Promise<AIClassification[]> {
        const promises = urls.map(item => 
            this.classifyUrl(item.url, item.title, item.description)
        );
        return Promise.all(promises);
    }
}

// Export singleton instance
export const aiClassificationService = AIClassificationService.getInstance();

/**
 * Simple fallback categorization that returns general category
 * (for backward compatibility only)
 */
export function categorizeLink(url: string, title?: string, description?: string): Category {
    // Always return general category - AI will handle the real classification
    return CATEGORIES.find(c => c.id === 'general')!;
}

/**
 * AI-only categorization function
 * Returns AI classification with mapped category
 */
export async function categorizeLinkWithAI(
    url: string, 
    title?: string, 
    description?: string,
    onAIResult?: (aiClassification: AIClassification) => void
): Promise<{
    category: Category;
    aiClassification: AIClassification;
}> {
    try {
        // Get AI classification
        const aiClassification = await aiClassificationService.classifyUrl(url, title, description);
        
        // Map AI category to our predefined categories
        const mappedCategory = mapAICategoryToRuleCategory(aiClassification.category);
        
        // Call callback if provided
        if (onAIResult) {
            onAIResult(aiClassification);
        }
        
        return {
            category: mappedCategory,
            aiClassification
        };
    } catch (error) {
        console.warn('AI classification failed:', error);
        
        // Fallback to general category
        const fallbackClassification: AIClassification = {
            category: 'Other',
            subcategory: 'Unknown',
            platform: 'Unknown'
        };
        
        return {
            category: CATEGORIES.find(c => c.id === 'general')!,
            aiClassification: fallbackClassification
        };
    }
}

/**
 * Batch categorization with AI for multiple links
 */
export async function categorizeLinksWithAI(
    links: { url: string; title?: string; description?: string }[],
    onProgress?: (completed: number, total: number) => void
): Promise<{
    url: string;
    category: Category;
    aiClassification?: AIClassification;
}[]> {
    const results = [];
    
    for (let i = 0; i < links.length; i++) {
        const link = links[i];
        const result = await categorizeLinkWithAI(link.url, link.title, link.description);
        
        results.push({
            url: link.url,
            ...result
        });
        
        if (onProgress) {
            onProgress(i + 1, links.length);
        }
    }
    
    return results;
}

/**
 * Get enhanced category mapping from AI classification to rule-based categories
 */
export function mapAICategoryToRuleCategory(aiCategory: string): Category {
    const categoryMapping: Record<string, string> = {
        'Technology': 'tech',
        'Social Media': 'social',
        'Entertainment': 'entertainment',
        'Education': 'education',
        'Business': 'business',
        'E-commerce': 'shopping',
        'News': 'news',
        'Finance': 'business',
        'Health': 'reference',
        'Sports': 'entertainment',
        'Travel': 'reference',
        'Food': 'reference',
        'Fashion': 'shopping',
        'Gaming': 'entertainment',
        'Government': 'reference',
        'Real Estate': 'business'
    };
    
    const categoryId = categoryMapping[aiCategory] || 'general';
    return CATEGORIES.find(c => c.id === categoryId) || CATEGORIES.find(c => c.id === 'general')!;
}

/**
 * Get all available categories
 */
export function getAllCategories(): Category[] {
    return CATEGORIES;
}

/**
 * Get a category by ID
 */
export function getCategoryById(id: string): Category | undefined {
    return CATEGORIES.find(category => category.id === id);
}

/**
 * Get categories that match a search query
 */
export function searchCategories(query: string): Category[] {
    const lowercaseQuery = query.toLowerCase();
    return CATEGORIES.filter(category =>
        category.name.toLowerCase().includes(lowercaseQuery) ||
        category.keywords?.some(keyword => keyword.toLowerCase().includes(lowercaseQuery))
    );
}

/**
 * Update or add a custom category (for future extensibility)
 */
export function addCustomCategory(category: Category): void {
    const existingIndex = CATEGORIES.findIndex(c => c.id === category.id);
    if (existingIndex !== -1) {
        CATEGORIES[existingIndex] = category;
    } else {
        CATEGORIES.push(category);
    }
}

/**
 * Get unique categories and subcategories from AI classifications
 */
export function getUniqueCategoriesFromLinks(links: any[]): string[] {
    const categories = new Set<string>();
    
    links.forEach(link => {
        // Add AI categories
        if (link.aiClassification?.category) {
            categories.add(link.aiClassification.category);
        }
        
        // Add subcategories (prefixed for distinction)
        if (link.aiClassification?.subcategory && 
            link.aiClassification.subcategory !== 'Unknown') {
            categories.add(`${link.aiClassification.subcategory} (Sub)`);
        }
    });
    
    return ['All', ...Array.from(categories).sort()];
}

/**
 * Filter links by AI category or subcategory
 */
export function filterLinksByCategory(links: any[], categoryName: string): any[] {
    if (!categoryName || categoryName === 'All') {
        return links;
    }
    
    // Check if this is a subcategory filter
    if (categoryName.endsWith(' (Sub)')) {
        const subcategoryName = categoryName.replace(' (Sub)', '');
        return links.filter(link => 
            link.aiClassification?.subcategory === subcategoryName
        );
    }
    
    // AI category filtering
    return links.filter(link => 
        link.aiClassification?.category === categoryName
    );
}

/**
 * Get category and subcategory statistics from AI classifications
 */
export function getCategoryStatistics(links: any[]): Record<string, number> {
    const stats: Record<string, number> = {};
    
    links.forEach(link => {
        // Count AI categories
        const categoryName = link.aiClassification?.category || 'Uncategorized';
        stats[categoryName] = (stats[categoryName] || 0) + 1;
        
        // Count subcategories
        if (link.aiClassification?.subcategory && 
            link.aiClassification.subcategory !== 'Unknown') {
            const subcategoryKey = `${link.aiClassification.subcategory} (Sub)`;
            stats[subcategoryKey] = (stats[subcategoryKey] || 0) + 1;
        }
    });
    
    return stats;
}

/**
 * Get AI classification progress statistics
 */
export function getAIClassificationProgress(links: any[]): {
    total: number;
    classified: number;
    analyzing: number;
    percentage: number;
} {
    const total = links.length;
    const classified = links.filter(link => link.aiClassification).length;
    const analyzing = links.filter(link => link.isAnalyzing).length;
    const percentage = total > 0 ? Math.round((classified / total) * 100) : 0;
    
    return {
        total,
        classified,
        analyzing,
        percentage
    };
}

/**
 * Format link data for display with AI classifications
 */
export function formatLinkForDisplay(link: any): {
    id: string;
    url: string;
    title?: string;
    description?: string;
    primaryCategory: string;
    subcategory?: string;
    platform?: string;
    displayText: string;
    categorySource: 'ai' | 'fallback';
    isAnalyzing: boolean;
} {
    const hasAI = !!link.aiClassification;
    const isAnalyzing = !!link.isAnalyzing;
    
    let categorySource: 'ai' | 'fallback' = hasAI ? 'ai' : 'fallback';
    let primaryCategory = hasAI ? link.aiClassification.category : (link.category?.name || 'General');
    let displayText = primaryCategory;
    
    if (hasAI) {
        const aiCategory = link.aiClassification.category;
        const subcategory = link.aiClassification.subcategory;
        
        primaryCategory = aiCategory;
        
        // Create display text with subcategory
        if (subcategory && subcategory !== 'Unknown') {
            displayText = `${primaryCategory} → ${subcategory}`;
        } else {
            displayText = primaryCategory;
        }
    }
    
    return {
        id: link.id,
        url: link.url,
        title: link.title,
        description: link.description,
        primaryCategory,
        subcategory: link.aiClassification?.subcategory,
        platform: link.aiClassification?.platform,
        displayText,
        categorySource,
        isAnalyzing
    };
}
