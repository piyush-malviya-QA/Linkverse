import { useCallback, useEffect, useState } from 'react';
import {
    AIClassification,
    categorizeLinkWithAI,
    Category,
    formatLinkForDisplay,
    getAIClassificationProgress,
    getAllCategories
} from '../utils/linkCategorization';

export interface EnhancedLink {
    id: string;
    url: string;
    title?: string;
    description?: string;
    category: Category;
    aiClassification?: AIClassification;
    isAnalyzing: boolean;
    timestamp: number;
}

export interface UseLinkCategorizationReturn {
    // State
    links: EnhancedLink[];
    isLoading: boolean;
    progress: {
        total: number;
        classified: number;
        analyzing: number;
        percentage: number;
    };

    // Actions
    addLink: (url: string, title?: string, description?: string) => void;
    removeLink: (id: string) => void;
    refreshAIClassification: (id: string) => Promise<void>;
    batchAnalyzeLinks: () => Promise<void>;
    
    // Utilities
    getFormattedLink: (id: string) => ReturnType<typeof formatLinkForDisplay> | null;
    getLinksByCategory: (categoryName: string) => EnhancedLink[];
    searchLinks: (query: string) => EnhancedLink[];
}

/**
 * Custom hook for managing link categorization with AI enhancement
 */
export function useLinkCategorization(initialLinks: EnhancedLink[] = []): UseLinkCategorizationReturn {
    const [links, setLinks] = useState<EnhancedLink[]>(initialLinks);
    const [isLoading, setIsLoading] = useState(false);

    // Generate unique ID for links
    const generateId = useCallback(() => {
        return `link_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }, []);

    // Add a new link with AI categorization
    const addLink = useCallback(async (url: string, title?: string, description?: string) => {
        const id = generateId();
        
        // Start with temporary link (analyzing state)
        const tempLink: EnhancedLink = {
            id,
            url,
            title,
            description,
            category: getAllCategories().find(c => c.id === 'general')!, // Temporary fallback
            isAnalyzing: true,
            timestamp: Date.now()
        };

        // Add link immediately in analyzing state
        setLinks(prev => [...prev, tempLink]);

        try {
            // Get AI categorization
            const result = await categorizeLinkWithAI(url, title, description);
            
            // Update with AI results
            setLinks(prev => prev.map(link => 
                link.id === id 
                    ? { 
                        ...link,
                        category: result.category,
                        aiClassification: result.aiClassification,
                        isAnalyzing: false
                    }
                    : link
            ));
        } catch (error) {
            console.error('AI categorization failed:', error);
            // Update to show failed state
            setLinks(prev => prev.map(link => 
                link.id === id 
                    ? { ...link, isAnalyzing: false }
                    : link
            ));
        }
    }, [generateId]);

    // Remove a link
    const removeLink = useCallback((id: string) => {
        setLinks(prev => prev.filter(link => link.id !== id));
    }, []);

    // Refresh AI classification for a specific link
    const refreshAIClassification = useCallback(async (id: string) => {
        const link = links.find(l => l.id === id);
        if (!link) return;

        setLinks(prev => prev.map(l => 
            l.id === id ? { ...l, isAnalyzing: true } : l
        ));

        try {
            const result = await categorizeLinkWithAI(link.url, link.title, link.description);
            setLinks(prev => prev.map(l => 
                l.id === id 
                    ? { 
                        ...l, 
                        aiClassification: result.aiClassification,
                        isAnalyzing: false
                    }
                    : l
            ));
        } catch (error) {
            console.warn(`AI re-classification failed for ${link.url}:`, error);
            setLinks(prev => prev.map(l => 
                l.id === id ? { ...l, isAnalyzing: false } : l
            ));
        }
    }, [links]);

    // Batch analyze all links that don't have AI classification
    const batchAnalyzeLinks = useCallback(async () => {
        const unanalyzedLinks = links.filter(link => !link.aiClassification && !link.isAnalyzing);
        if (unanalyzedLinks.length === 0) return;

        setIsLoading(true);
        
        // Mark all unanalyzed links as analyzing
        setLinks(prev => prev.map(link => 
            unanalyzedLinks.some(ul => ul.id === link.id)
                ? { ...link, isAnalyzing: true }
                : link
        ));

        try {
            // Process links in batches to avoid overwhelming the API
            const batchSize = 3;
            for (let i = 0; i < unanalyzedLinks.length; i += batchSize) {
                const batch = unanalyzedLinks.slice(i, i + batchSize);
                
                const promises = batch.map(async link => {
                    try {
                        const result = await categorizeLinkWithAI(link.url, link.title, link.description);
                        return { id: link.id, result };
                    } catch (error) {
                        console.warn(`Batch AI classification failed for ${link.url}:`, error);
                        return { id: link.id, result: null };
                    }
                });

                const results = await Promise.all(promises);
                
                // Update links with results
                setLinks(prev => prev.map(link => {
                    const result = results.find(r => r.id === link.id);
                    if (result) {
                        return {
                            ...link,
                            aiClassification: result.result?.aiClassification,
                            isAnalyzing: false
                        };
                    }
                    return link;
                }));

                // Small delay between batches to be respectful to the API
                if (i + batchSize < unanalyzedLinks.length) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            }
        } finally {
            setIsLoading(false);
        }
    }, [links]);

    // Get formatted link for display
    const getFormattedLink = useCallback((id: string) => {
        const link = links.find(l => l.id === id);
        if (!link) return null;
        return formatLinkForDisplay(link);
    }, [links]);

    // Get links by category (supports both rule-based and AI categories)
    const getLinksByCategory = useCallback((categoryName: string) => {
        if (!categoryName || categoryName === 'All') {
            return links;
        }
        return links.filter(link => 
            link.category.name === categoryName || 
            link.aiClassification?.category === categoryName
        );
    }, [links]);

    // Search links by query
    const searchLinks = useCallback((query: string) => {
        if (!query.trim()) return links;
        
        const lowercaseQuery = query.toLowerCase();
        return links.filter(link => 
            link.url.toLowerCase().includes(lowercaseQuery) ||
            link.title?.toLowerCase().includes(lowercaseQuery) ||
            link.description?.toLowerCase().includes(lowercaseQuery) ||
            link.category.name.toLowerCase().includes(lowercaseQuery) ||
            link.aiClassification?.category.toLowerCase().includes(lowercaseQuery) ||
            link.aiClassification?.subcategory.toLowerCase().includes(lowercaseQuery) ||
            link.aiClassification?.platform.toLowerCase().includes(lowercaseQuery)
        );
    }, [links]);

    // Calculate progress
    const progress = getAIClassificationProgress(links);

    return {
        // State
        links,
        isLoading,
        progress,

        // Actions
        addLink,
        removeLink,
        refreshAIClassification,
        batchAnalyzeLinks,

        // Utilities
        getFormattedLink,
        getLinksByCategory,
        searchLinks
    };
}

/**
 * Hook for AI classification statistics
 */
export function useAIClassificationStats(links: EnhancedLink[]) {
    const [stats, setStats] = useState({
        categoryDistribution: {} as Record<string, number>,
        platformDistribution: {} as Record<string, number>,
        subcategoryDistribution: {} as Record<string, number>,
        accuracyMetrics: {
            totalClassified: 0,
            highConfidence: 0,
            mediumConfidence: 0,
            lowConfidence: 0
        }
    });

    useEffect(() => {
        const categoryDist: Record<string, number> = {};
        const platformDist: Record<string, number> = {};
        const subcategoryDist: Record<string, number> = {};
        let totalClassified = 0;

        links.forEach(link => {
            if (link.aiClassification) {
                totalClassified++;
                
                // Category distribution
                const category = link.aiClassification.category;
                categoryDist[category] = (categoryDist[category] || 0) + 1;
                
                // Platform distribution
                const platform = link.aiClassification.platform;
                if (platform && platform !== 'Unknown') {
                    platformDist[platform] = (platformDist[platform] || 0) + 1;
                }
                
                // Subcategory distribution
                const subcategory = link.aiClassification.subcategory;
                if (subcategory && subcategory !== 'Unknown') {
                    subcategoryDist[subcategory] = (subcategoryDist[subcategory] || 0) + 1;
                }
            }
        });

        setStats({
            categoryDistribution: categoryDist,
            platformDistribution: platformDist,
            subcategoryDistribution: subcategoryDist,
            accuracyMetrics: {
                totalClassified,
                highConfidence: Math.floor(totalClassified * 0.8), // Simulated
                mediumConfidence: Math.floor(totalClassified * 0.15),
                lowConfidence: Math.floor(totalClassified * 0.05)
            }
        });
    }, [links]);

    return stats;
}
