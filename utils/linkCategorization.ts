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
    // New fields for enhanced categorization
    primary_category?: string;
    secondary_category?: string;
    domain?: string;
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
    private readonly apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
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

        if (!this.apiKey) {
            console.warn('⚠️ Gemini API key is not configured. Falling back to local classification.');
            return this.getFallbackClassification(url, title);
        }
        
        const headers = {
            'Content-Type': 'application/json',
            'X-goog-api-key': this.apiKey
        };

        const contextText = [title, description].filter(Boolean).join(' ');
        
        const prompt = `You are given metadata of a link (title, description, url).

Identify the Primary Category by understanding the broad theme or subject.

Identify the Secondary Category as a more specific sub-genre or sub-topic of the primary category.

Extract the Domain from the URL.

The categories should not be pre-defined or hardcoded. Infer them naturally from the context of the metadata.

URL: ${urlInfo.fullUrl}
Title: ${title || 'N/A'}
Description: ${description || 'N/A'}

Based on this information:
- This appears to be from domain: ${urlInfo.domain}
- Title suggests it's about: ${title || 'content analysis needed'}
- Description indicates: ${description || 'content analysis needed'}

Please analyze and categorize this content.

Return the result in this EXACT format:

Primary Category: [broad theme]
Secondary Category: [specific sub-topic]  
Domain: [domain name only]

Example for a YouTube comedy video:
Primary Category: Entertainment
Secondary Category: Comedy Sketch
Domain: youtube.com

Now analyze the given content:`;

        const payload = {
            contents: [{
                parts: [{
                    text: prompt
                }]
            }]
        };

        console.log('🤖 DEBUG: Sending request to Gemini AI:', {
            url: this.baseUrl,
            input_data: {
                url: urlInfo.fullUrl,
                title: title || 'N/A',
                description: description || 'N/A',
                domain: urlInfo.domain,
                firstPathPart: urlInfo.firstPathPart,
                queryParams: urlInfo.queryParams
            },
            prompt_length: prompt.length,
            payload: payload
        });

        try {
            const response = await fetch(this.baseUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify(payload)
            });

            console.log('📡 DEBUG: Gemini AI response status:', {
                status: response.status,
                statusText: response.statusText,
                ok: response.ok
            });

            if (response.ok) {
                const result = await response.json();
                
                console.log('📥 DEBUG: Raw Gemini AI response:', result);
                
                if (result.candidates?.[0]?.content?.parts?.[0]?.text) {
                    const generatedText = result.candidates[0].content.parts[0].text.trim();
                    
                    console.log('📝 DEBUG: Gemini AI generated text:', {
                        raw_text: generatedText,
                        text_length: generatedText.length
                    });
                    
                    try {
                        // Parse the new text-based format
                        console.log('🔍 DEBUG: Attempting to parse AI response with regex patterns...');
                        
                        // More flexible regex patterns
                        const primaryCategoryMatch = generatedText.match(/Primary Category:\s*(.+?)(?:\n|$)/i);
                        const secondaryCategoryMatch = generatedText.match(/Secondary Category:\s*(.+?)(?:\n|$)/i);
                        const domainMatch = generatedText.match(/Domain:\s*(.+?)(?:\n|$)/i);
                        
                        console.log('🔍 DEBUG: Regex match results:', {
                            primaryCategoryMatch: primaryCategoryMatch ? primaryCategoryMatch[1] : 'NO MATCH',
                            secondaryCategoryMatch: secondaryCategoryMatch ? secondaryCategoryMatch[1] : 'NO MATCH',
                            domainMatch: domainMatch ? domainMatch[1] : 'NO MATCH',
                            fullText: generatedText.substring(0, 500) + (generatedText.length > 500 ? '...' : '')
                        });
                        
                        let primary_category = primaryCategoryMatch ? primaryCategoryMatch[1].trim() : null;
                        let secondary_category = secondaryCategoryMatch ? secondaryCategoryMatch[1].trim() : null;
                        let domain = domainMatch ? domainMatch[1].trim() : urlInfo.domain;
                        
                        // If we didn't get matches, try alternative parsing
                        if (!primary_category || !secondary_category) {
                            console.log('🔄 DEBUG: Primary regex failed, trying alternative parsing...');
                            
                            // Try to find categories in any line format
                            const lines = generatedText.split('\n').map((line: string) => line.trim()).filter((line: string) => line.length > 0);
                            
                            for (const line of lines) {
                                if (line.toLowerCase().includes('primary') && line.includes(':')) {
                                    primary_category = line.split(':')[1]?.trim() || primary_category;
                                }
                                if (line.toLowerCase().includes('secondary') && line.includes(':')) {
                                    secondary_category = line.split(':')[1]?.trim() || secondary_category;
                                }
                                if (line.toLowerCase().includes('domain') && line.includes(':')) {
                                    domain = line.split(':')[1]?.trim() || domain;
                                }
                            }
                        }
                        
                        // Final fallbacks
                        primary_category = primary_category || 'Other';
                        secondary_category = secondary_category || 'Unknown';
                        
                        // If AI returned "Information Unavailable", use smart fallback
                        if (primary_category === 'Information Unavailable' || primary_category === 'Other') {
                            console.log('🔄 DEBUG: AI returned unavailable info, using smart fallback...');
                            const smartFallback = this.getFallbackClassification(url, title);
                            primary_category = smartFallback.primary_category;
                            secondary_category = smartFallback.secondary_category;
                            console.log('🔄 DEBUG: Smart fallback result:', { primary_category, secondary_category });
                        }
                        
                        console.log('✅ DEBUG: Parsed Gemini AI classification:', {
                            primary_category,
                            secondary_category,
                            domain,
                            raw_text: generatedText
                        });
                        
                        const finalClassification: AIClassification = {
                            category: primary_category,
                            subcategory: secondary_category,
                            platform: domain,
                            primary_category,
                            secondary_category,
                            domain
                        };
                        
                        console.log('🎯 DEBUG: Final AI classification result:', finalClassification);
                        
                        return finalClassification;
                    } catch (parseError) {
                        console.error('❌ DEBUG: Failed to parse Gemini AI response:', {
                            error: parseError,
                            raw_text: generatedText,
                            parseError_details: parseError instanceof Error ? parseError.message : 'Unknown error'
                        });
                        
                        // If parsing fails, try to extract some basic info anyway
                        console.log('🔄 DEBUG: Attempting basic fallback parsing...');
                        
                        // Try to find any category-like words in the response
                        const lines = generatedText.split('\n').filter((line: string) => line.trim());
                        let fallbackPrimary = 'Other';
                        let fallbackSecondary = 'Unknown';
                        
                        // Look for patterns that might indicate categories
                        for (const line of lines) {
                            if (line.toLowerCase().includes('entertainment') || 
                                line.toLowerCase().includes('comedy') ||
                                line.toLowerCase().includes('movie') ||
                                line.toLowerCase().includes('video')) {
                                fallbackPrimary = 'Entertainment';
                                fallbackSecondary = 'Video Content';
                                break;
                            }
                        }
                        
                        const fallbackClassification: AIClassification = {
                            category: fallbackPrimary,
                            subcategory: fallbackSecondary,
                            platform: urlInfo.domain,
                            primary_category: fallbackPrimary,
                            secondary_category: fallbackSecondary,
                            domain: urlInfo.domain
                        };
                        
                        console.log('🔄 DEBUG: Using enhanced fallback classification:', fallbackClassification);
                        return fallbackClassification;
                    }
                } else {
                    console.error('❌ DEBUG: No text content in Gemini AI response:', result);
                }
            } else {
                console.error('❌ DEBUG: Gemini AI API request failed:', {
                    status: response.status,
                    statusText: response.statusText
                });
            }
            
            return this.getFallbackClassification(url, title);
        } catch (error) {
            console.error('❌ DEBUG: Gemini AI request error:', error);
            return this.getFallbackClassification(url, title);
        }
    }

    private getFallbackClassification(url?: string, title?: string): AIClassification {
        let primary_category = 'Other';
        let secondary_category = 'Unknown';
        let domain = 'Unknown';
        
        if (url) {
            try {
                const urlObj = new URL(url);
                domain = urlObj.hostname.replace('www.', '');
                
                // YouTube specific fallback
                if (domain.includes('youtube.com') || domain.includes('youtu.be')) {
                    primary_category = 'Entertainment';
                    
                    if (title) {
                        const lowerTitle = title.toLowerCase();
                        if (lowerTitle.includes('comedy') || lowerTitle.includes('funny') || lowerTitle.includes('joke') || lowerTitle.includes('rants')) {
                            secondary_category = 'Comedy';
                        } else if (lowerTitle.includes('movie') || lowerTitle.includes('film') || lowerTitle.includes('rewind') || lowerTitle.includes('jolly llb')) {
                            secondary_category = 'Movie Content';
                        } else if (lowerTitle.includes('music') || lowerTitle.includes('song')) {
                            secondary_category = 'Music';
                        } else if (lowerTitle.includes('judge') || lowerTitle.includes('legal') || lowerTitle.includes('court')) {
                            secondary_category = 'Legal/Drama';
                        } else {
                            secondary_category = 'Video Content';
                        }
                    } else {
                        secondary_category = 'Video Content';
                    }
                    domain = 'youtube.com';
                }
            } catch (e) {
                console.log('Failed to parse URL for fallback classification');
            }
        }
        
        return {
            category: primary_category,
            subcategory: secondary_category,
            platform: domain,
            primary_category,
            secondary_category,
            domain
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
    console.log('🎯 DEBUG: Starting AI categorization for:', {
        url,
        title,
        description
    });

    try {
        // Get AI classification
        const aiClassification = await aiClassificationService.classifyUrl(url, title, description);
        
        console.log('🤖 DEBUG: AI classification received:', aiClassification);
        
        // Map AI category to our predefined categories
        const mappedCategory = mapAICategoryToRuleCategory(aiClassification.category);
        
        console.log('🗂️ DEBUG: Mapped to predefined category:', {
            ai_category: aiClassification.category,
            mapped_category: {
                id: mappedCategory.id,
                name: mappedCategory.name,
                icon: mappedCategory.icon
            }
        });
        
        // Call callback if provided
        if (onAIResult) {
            onAIResult(aiClassification);
        }
        
        const result = {
            category: mappedCategory,
            aiClassification
        };
        
        console.log('✅ DEBUG: Final categorization result:', result);
        
        return result;
    } catch (error) {
        console.error('❌ DEBUG: AI categorization failed:', error);
        
        // Fallback to general category
        const fallbackClassification: AIClassification = {
            category: 'Other',
            subcategory: 'Unknown',
            platform: 'Unknown'
        };
        
        const fallbackResult = {
            category: CATEGORIES.find(c => c.id === 'general')!,
            aiClassification: fallbackClassification
        };
        
        console.log('🔄 DEBUG: Using fallback categorization:', fallbackResult);
        
        return fallbackResult;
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
