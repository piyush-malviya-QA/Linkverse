import { saveLink, listCollections } from './db'
import { installUnfurlRules } from './unfurlPolicy'
import { extractMetaFromDom, DomMetadata } from './domExtractor'
import { analyzeActiveTab, analyzeRemoteUrl } from './analyze'
import type { SWMessage, SWResponse } from '../shared/messages'

// ── Boot ─────────────────────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(async () => {
  await installUnfurlRules()
  chrome.contextMenus.create({
    id: 'save-link',
    title: 'Save to Linkverse',
    contexts: ['link'],
  })
})

// Re-install DNR rules on every SW restart (rules are dynamic, not persistent across restarts)
installUnfurlRules().catch(console.error)

// ── Message handler (popup ↔ SW) ─────────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (message: SWMessage, _sender, sendResponse: (r: SWResponse) => void) => {
    handleMessage(message).then(sendResponse).catch((err) => {
      sendResponse({ type: 'ERROR', message: String(err) })
    })
    return true  // keeps the message channel open for async response
  }
)

async function handleMessage(message: SWMessage): Promise<SWResponse> {
  switch (message.type) {
    case 'ANALYZE_TAB': {
      try {
        // Path A: inject content script to read live DOM
        const results = await chrome.scripting.executeScript({
          target: { tabId: message.tabId },
          func: extractMetaFromDom,
        }).catch(() => null)

        const domMetaResult = results?.[0]
        if (domMetaResult?.result) {
          const result = await analyzeActiveTab(domMetaResult.result as DomMetadata, message.tabUrl)
          return { type: 'ANALYSIS_RESULT', result }
        }

        // Fallback to Path B if executeScript failed (PDF, chrome://, etc.)
        const result = await analyzeRemoteUrl(message.tabUrl)
        if (result.title === 'Link' && message.tabTitle) result.title = message.tabTitle
        return { type: 'ANALYSIS_RESULT', result }
      } catch (err) {
        return { type: 'ERROR', message: String(err) }
      }
    }

    case 'SAVE_LINK': {
      try {
        const { result, tags, collectionId } = message
        const link = {
          id: crypto.randomUUID(),
          url: result.resolvedUrl || result.cleanedUrl,
          originalUrl: result.isShortened ? result.originalUrl : undefined,
          title: result.title,
          description: result.description,
          domain: result.domain,
          platform: result.platform,
          image: result.image,
          favicon: result.favicon,
          author: result.author,
          status: result.status,
          errorDetail: result.errorDetail,
          tags,
          collectionId: collectionId ?? undefined,
          createdAt: new Date().toISOString(),
          state: 'unread' as const,
        }
        const saved = await saveLink(link, tags)
        const isDuplicate = saved.id !== link.id
        return { type: 'SAVE_RESULT', saved: !isDuplicate, duplicate: isDuplicate, link: saved }
      } catch (err) {
        return { type: 'ERROR', message: String(err) }
      }
    }

    case 'LIST_COLLECTIONS': {
      const cols = await listCollections()
      return { type: 'COLLECTIONS_RESULT', collections: cols }
    }

    default:
      return { type: 'ERROR', message: 'Unknown message type' }
  }
}

// ── Context menu (Path B: right-click a link target) ─────────────────────────

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== 'save-link' || !info.linkUrl) return

  try {
    const result = await analyzeRemoteUrl(info.linkUrl)

    await saveLink({
      id: crypto.randomUUID(),
      url: result.resolvedUrl || result.cleanedUrl,
      originalUrl: result.isShortened ? result.originalUrl : undefined,
      title: result.title,
      description: result.description,
      domain: result.domain,
      platform: result.platform,
      image: result.image,
      favicon: result.favicon,
      author: result.author,
      status: result.status,
      errorDetail: result.errorDetail,
      tags: [],
      createdAt: new Date().toISOString(),
      state: 'unread',
    }, [])

    // Show badge confirmation for 2 seconds
    chrome.action.setBadgeText({ text: '✓' })
    chrome.action.setBadgeBackgroundColor({ color: '#16A34A' })
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 2_000)
  } catch (err) {
    console.error('[Linkverse SW] context menu save failed:', err)
  }
})
