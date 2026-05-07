import * as FileSystem from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import validator from 'validator';
import {
    ActivityIndicator,
    Button,
    IconButton,
    ProgressBar,
    Snackbar,
    Surface,
    Text,
    TextInput,
    useTheme,
} from 'react-native-paper';
import { Link } from '../../interfaces/interfaces';
import { generateLinkId } from '../../utils/idGenerator';
import { resolveUrl } from '../../utils/urlResolver';
import { checkLinkStatus } from '../../utils/linkChecker';
import { fetchOEmbed } from '../../utils/oEmbed';
import { lightTheme, darkTheme } from '../../constants/theme';
import { LinkCard } from '../../components/LinkCard';

const validateUrl = (input: string): { isValid: boolean; url?: string; error?: string } => {
    if (!input?.trim()) return { isValid: false, error: 'Please enter a URL' };
    let formatted = input.trim();
    if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
        formatted = 'https://' + formatted;
    }
    const isValid = validator.isURL(formatted, {
        protocols: ['http', 'https'],
        require_protocol: true,
        require_host: true,
        require_valid_protocol: true,
    });
    if (!isValid) return { isValid: false, error: 'Please enter a valid URL (e.g., example.com)' };
    return { isValid: true, url: formatted };
};

const fetchHtmlPreview = async (url: string) => {
    const response = await fetch(url, {
        method: 'GET',
        headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();

    const extract = (html: string, ...patterns: RegExp[]) => {
        for (const p of patterns) { const m = html.match(p); if (m?.[1]?.trim()) return m[1].trim(); }
        return null;
    };

    const title = extract(html,
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i,
        /<title[^>]*>([^<]+)<\/title>/i,
    );
    const description = extract(html,
        /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
    );
    const image = extract(html,
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    );

    return { title: title || 'Link', description: description || '', image };
};

export default function AddLink() {
    const colorScheme = useColorScheme();
    const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
    const paperTheme = useTheme();

    const [url, setUrl] = useState('');
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');
    const [urlError, setUrlError] = useState('');
    const [isPendingAutoAnalysis, setIsPendingAutoAnalysis] = useState(false);

    const { sharedUrl } = useLocalSearchParams();
    const isMountedRef = useRef(true);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sharedUrlTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const processedSharedUrlRef = useRef<string | null>(null);

    const clearAllStates = useCallback(() => {
        setUrl('');
        setIsAnalyzing(false);
        setAutoSaveStatus('idle');
        setLinkData(null);
        setUrlError('');
        processedSharedUrlRef.current = null;
        if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
        if (sharedUrlTimeoutRef.current) { clearTimeout(sharedUrlTimeoutRef.current); sharedUrlTimeoutRef.current = null; }
    }, []);

    const showSnackbar = (message: string) => {
        setSnackbarMessage(message);
        setSnackbarVisible(true);
    };

    const analyzeUrl = async (urlToAnalyze: string) => {
        const validation = validateUrl(urlToAnalyze);
        if (!validation.isValid) {
            setUrlError(validation.error || 'Invalid URL');
            setIsPendingAutoAnalysis(false);
            return;
        }

        setUrlError('');
        setIsPendingAutoAnalysis(false);
        setIsAnalyzing(true);
        setAutoSaveStatus('idle');

        try {
            const { resolvedUrl, originalUrl } = await resolveUrl(validation.url!);
            const effectiveUrl = resolvedUrl;

            const { status, isAuthGated } = await checkLinkStatus(effectiveUrl);

            if (status === 'dead') {
                setUrlError('This link appears to be dead (page not found or server error). Please check the URL.');
                setIsAnalyzing(false);
                return;
            }

            if (isAuthGated) {
                showSnackbar('This page requires login — saving anyway, but preview may be limited.');
            }

            let preview = { title: 'Link', description: '', image: null as string | null };

            const oEmbed = await fetchOEmbed(effectiveUrl);
            if (oEmbed) {
                preview = {
                    title: oEmbed.title || 'Link',
                    description: oEmbed.author ? `by ${oEmbed.author}` : '',
                    image: oEmbed.thumbnail,
                };
            } else {
                try {
                    const result = await fetchHtmlPreview(effectiveUrl);
                    preview = { title: result.title, description: result.description, image: result.image };
                } catch {
                    // fallback: use domain as title
                }
            }

            if (!isMountedRef.current) return;

            const domain = new URL(effectiveUrl).hostname.replace(/^www\./, '');

            const newLinkData: Partial<Link> = {
                id: await generateLinkId(),
                title: preview.title,
                description: preview.description,
                url: effectiveUrl,
                originalUrl: originalUrl !== effectiveUrl ? originalUrl : undefined,
                status,
                domain,
                image: preview.image || undefined,
                createdAt: new Date().toISOString(),
            };

            setLinkData(newLinkData);
            setAutoSaveStatus('saving');

            timeoutRef.current = setTimeout(async () => {
                if (!isMountedRef.current) return;
                await handleSaveLink(newLinkData as Link, true);
            }, 1000);

        } catch (error) {
            if (!isMountedRef.current) return;
            setUrlError('Failed to analyze link. Please check the URL and try again.');
        } finally {
            if (isMountedRef.current) setIsAnalyzing(false);
        }
    };

    const handleSaveLink = async (link: Link, isAutoSave = false) => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            let existingLinks: Link[] = [];
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (fileInfo.exists) {
                existingLinks = JSON.parse(await FileSystem.readAsStringAsync(fileUri));
            }

            // compare resolved URLs so bit.ly/xyz and example.com/page don't create duplicates
            if (existingLinks.some(l => l.url === link.url)) {
                showSnackbar('This link already exists in your collection');
                setAutoSaveStatus('error');
                return;
            }

            existingLinks.unshift(link);
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(existingLinks));

            if (isAutoSave) {
                setAutoSaveStatus('saved');
                setTimeout(() => {
                    if (isMountedRef.current) { clearAllStates(); router.push('/(tabs)'); }
                }, 3000);
            } else {
                showSnackbar('Link saved successfully!');
                clearAllStates();
                router.push('/(tabs)');
            }
        } catch {
            setAutoSaveStatus('error');
            showSnackbar('Failed to save link. Please try again.');
        }
    };

    const handleUrlSubmit = () => {
        setIsPendingAutoAnalysis(false);
        if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
        Keyboard.dismiss();
        if (url.trim()) analyzeUrl(url.trim());
    };

    const handleUrlChange = (text: string) => {
        setUrl(text);
        setUrlError('');
        setIsPendingAutoAnalysis(false);
        if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
        setAutoSaveStatus('idle');
        setLinkData(null);

        const trimmed = text.trim();
        if (trimmed && validator.isURL(trimmed, { protocols: ['http', 'https'], require_protocol: true, require_valid_protocol: true, allow_underscores: true })) {
            setIsPendingAutoAnalysis(true);
            timeoutRef.current = setTimeout(() => {
                setIsPendingAutoAnalysis(false);
                Keyboard.dismiss();
                analyzeUrl(trimmed);
            }, 800);
        }
    };

    useEffect(() => {
        if (sharedUrl && typeof sharedUrl === 'string' && sharedUrl !== processedSharedUrlRef.current) {
            processedSharedUrlRef.current = sharedUrl;
            setUrl(sharedUrl);
            sharedUrlTimeoutRef.current = setTimeout(() => analyzeUrl(sharedUrl), 500);
        }
        return () => {
            isMountedRef.current = false;
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            if (sharedUrlTimeoutRef.current) clearTimeout(sharedUrlTimeoutRef.current);
        };
    }, [sharedUrl]);

    const renderStatusIndicator = () => {
        if (autoSaveStatus === 'saving') return (
            <View style={styles.statusContainer}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginLeft: 8 }}>Saving...</Text>
            </View>
        );
        if (autoSaveStatus === 'saved') return (
            <View style={styles.statusContainer}>
                <IconButton icon="check-circle" iconColor={theme.colors.primary} size={16} />
                <Text variant="bodySmall" style={{ color: theme.colors.primary }}>Auto-saved</Text>
            </View>
        );
        if (autoSaveStatus === 'error') return (
            <View style={styles.statusContainer}>
                <IconButton icon="alert-circle" iconColor={theme.colors.error} size={16} />
                <Text variant="bodySmall" style={{ color: theme.colors.error }}>Save failed</Text>
            </View>
        );
        return null;
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['top', 'left', 'right']}>
            <Surface style={[styles.header, { backgroundColor: theme.colors.surface }]}>
                <Text variant="headlineMedium" style={{ color: theme.colors.onSurface }}>Add New Link</Text>
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                    Paste or type a URL to save it
                </Text>
            </Surface>

            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                <Surface style={[styles.inputSection, { backgroundColor: theme.colors.surface }]}>
                    <TextInput
                        label="URL or Link"
                        value={url}
                        onChangeText={handleUrlChange}
                        onSubmitEditing={handleUrlSubmit}
                        placeholder="https://example.com"
                        mode="outlined"
                        style={styles.urlInput}
                        error={!!urlError}
                        disabled={isAnalyzing}
                        right={
                            <TextInput.Icon
                                icon={isAnalyzing ? 'loading' : isPendingAutoAnalysis ? 'clock-outline' : 'arrow-right'}
                                onPress={handleUrlSubmit}
                                disabled={isAnalyzing || !url.trim()}
                            />
                        }
                    />
                    {urlError ? (
                        <Text variant="bodySmall" style={{ color: theme.colors.error, marginTop: 4 }}>{urlError}</Text>
                    ) : isPendingAutoAnalysis ? (
                        <Text variant="bodySmall" style={{ color: theme.colors.primary, marginTop: 4 }}>Auto-analysis starting...</Text>
                    ) : null}
                    {renderStatusIndicator()}
                </Surface>

                {isAnalyzing && (
                    <Surface style={[styles.loadingSection, { backgroundColor: theme.colors.surface }]}>
                        <ProgressBar indeterminate color={theme.colors.primary} style={styles.progressBar} />
                        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 12 }}>
                            Fetching link info...
                        </Text>
                    </Surface>
                )}

                {linkData && (
                    <View style={styles.previewContainer}>
                        <Text variant="titleMedium" style={{ color: theme.colors.onSurface, marginBottom: 12 }}>Preview</Text>
                        <LinkCard link={linkData as Link} onDelete={() => {}} onSelect={() => {}} />
                    </View>
                )}

                {linkData && autoSaveStatus !== 'saved' && (
                    <Surface style={[styles.actionSection, { backgroundColor: theme.colors.surface }]}>
                        <Button mode="contained" onPress={() => handleSaveLink(linkData as Link, false)} disabled={isAnalyzing} style={styles.saveButton}>
                            Save Link
                        </Button>
                    </Surface>
                )}
            </ScrollView>

            <Snackbar
                visible={snackbarVisible}
                onDismiss={() => setSnackbarVisible(false)}
                duration={3000}
                style={{ backgroundColor: theme.colors.inverseSurface }}
            >
                <Text style={{ color: theme.colors.inverseOnSurface }}>{snackbarMessage}</Text>
            </Snackbar>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { padding: 16, elevation: 2 },
    content: { flex: 1, padding: 16 },
    inputSection: { padding: 16, borderRadius: 16, marginBottom: 16, elevation: 1 },
    urlInput: { marginBottom: 8 },
    statusContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    loadingSection: { padding: 16, borderRadius: 16, marginBottom: 16, elevation: 1 },
    progressBar: { height: 4, borderRadius: 2 },
    previewContainer: { marginBottom: 16 },
    actionSection: { padding: 16, borderRadius: 16, marginBottom: 16, elevation: 1 },
    saveButton: { paddingVertical: 8 },
});
