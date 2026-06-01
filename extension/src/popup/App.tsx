import React, { useEffect, useState } from 'react'
import type { AnalysisResult } from '../background/analyze'
import type { Collection } from '@app/interfaces/interfaces'
import type { SWMessage, SWResponse } from '../shared/messages'
import { Button } from './components/Button'
import { PreviewCard } from './components/PreviewCard'
import { TagInput } from './components/TagInput'
import { CollectionPicker } from './components/CollectionPicker'

type AppState =
  | { phase: 'analyzing' }
  | { phase: 'preview'; result: AnalysisResult }
  | { phase: 'saving'; result: AnalysisResult }
  | { phase: 'saved' }
  | { phase: 'duplicate' }
  | { phase: 'error'; message: string }

function sendMessage(msg: SWMessage): Promise<SWResponse> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (response: SWResponse) => {
      if (chrome.runtime.lastError) return reject(chrome.runtime.lastError)
      resolve(response)
    })
  })
}

export default function App() {
  const [state, setState] = useState<AppState>({ phase: 'analyzing' })
  const [tags, setTags] = useState<string[]>([])
  const [collectionId, setCollectionId] = useState<string | null>(null)
  const [collections, setCollections] = useState<Collection[]>([])

  useEffect(() => {
    async function init() {
      try {
        // Load collections
        const colsResp = await sendMessage({ type: 'LIST_COLLECTIONS' })
        if (colsResp.type === 'COLLECTIONS_RESULT') setCollections(colsResp.collections)

        // Get active tab and analyze
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
        if (!tab?.id || !tab.url) {
          setState({ phase: 'error', message: 'Cannot save this page.' })
          return
        }

        const resp = await sendMessage({
          type: 'ANALYZE_TAB',
          tabId: tab.id,
          tabUrl: tab.url,
          tabTitle: tab.title ?? '',
        })

        if (resp.type === 'ANALYSIS_RESULT') {
          setState({ phase: 'preview', result: resp.result })
        } else if (resp.type === 'ERROR') {
          setState({ phase: 'error', message: resp.message })
        }
      } catch (err) {
        setState({ phase: 'error', message: String(err) })
      }
    }
    init()
  }, [])

  async function handleSave() {
    if (state.phase !== 'preview') return
    setState({ phase: 'saving', result: state.result })

    try {
      const resp = await sendMessage({
        type: 'SAVE_LINK',
        result: state.result,
        tags,
        collectionId,
      })

      if (resp.type === 'SAVE_RESULT') {
        setState({ phase: resp.duplicate ? 'duplicate' : 'saved' })
      } else if (resp.type === 'ERROR') {
        setState({ phase: 'error', message: resp.message })
      }
    } catch (err) {
      setState({ phase: 'error', message: String(err) })
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (state.phase === 'analyzing') {
    return (
      <div className="p-3">
        <div className="flex items-center gap-2 px-1 py-1 mb-1">
          <span className="text-xs font-semibold text-muted">Linkverse</span>
        </div>
        <PreviewCard result={{} as AnalysisResult} loading />
      </div>
    )
  }

  if (state.phase === 'saved') {
    return (
      <div className="p-4 text-center">
        <div className="text-2xl mb-2">✓</div>
        <p className="text-sm font-medium text-text">Saved!</p>
        <p className="text-xs text-muted mt-1">Link added to your library</p>
      </div>
    )
  }

  if (state.phase === 'duplicate') {
    return (
      <div className="p-4 text-center">
        <div className="text-2xl mb-2">📌</div>
        <p className="text-sm font-medium text-text">Already saved</p>
        <p className="text-xs text-muted mt-1">This link is already in your library</p>
      </div>
    )
  }

  if (state.phase === 'error') {
    return (
      <div className="p-4 text-center">
        <p className="text-sm font-medium text-red-600">Could not save</p>
        <p className="text-xs text-muted mt-1">{state.message}</p>
      </div>
    )
  }

  // phase === 'preview' | 'saving'
  const result = 'result' in state ? state.result : null
  const isSaving = state.phase === 'saving'

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-line">
        <span className="text-xs font-semibold text-muted">Linkverse</span>
      </div>

      {/* Preview */}
      {result && <PreviewCard result={result} />}

      {/* Status warning */}
      {result && (result.status !== 'ok' || result.isAuthGated) && (
        <div className="mx-3 px-2 py-1 text-xs rounded bg-amber-50 text-amber-700 border border-amber-200">
          {result.status === 'dead' && '⚠ This link may be dead'}
          {result.isAuthGated && '🔒 Login required to view'}
        </div>
      )}

      {/* Form */}
      <div className="px-3 pb-2 flex flex-col gap-2 border-t border-line pt-2">
        <TagInput value={tags} onChange={setTags} />
        {collections.length > 0 && (
          <CollectionPicker collections={collections} value={collectionId} onChange={setCollectionId} />
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-line">
        <Button variant="ghost" onClick={() => window.close()}>Cancel</Button>
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  )
}
