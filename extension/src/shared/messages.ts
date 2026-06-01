import type { AnalysisResult } from '../background/analyze'
import type { Link, Collection } from '@app/interfaces/interfaces'

// ── Popup → SW ───────────────────────────────────────────────────────────────

export interface AnalyzeTabMessage {
  type: 'ANALYZE_TAB'
  tabId: number
  tabUrl: string
  tabTitle: string
}

export interface SaveLinkMessage {
  type: 'SAVE_LINK'
  result: AnalysisResult
  tags: string[]
  collectionId: string | null
}

export interface ListCollectionsMessage {
  type: 'LIST_COLLECTIONS'
}

export type SWMessage = AnalyzeTabMessage | SaveLinkMessage | ListCollectionsMessage

// ── SW → Popup ───────────────────────────────────────────────────────────────

export interface AnalysisResponse {
  type: 'ANALYSIS_RESULT'
  result: AnalysisResult
}

export interface SaveResponse {
  type: 'SAVE_RESULT'
  saved: boolean
  duplicate: boolean
  link: Link | null
}

export interface CollectionsResponse {
  type: 'COLLECTIONS_RESULT'
  collections: Collection[]
}

export interface ErrorResponse {
  type: 'ERROR'
  message: string
}

export type SWResponse = AnalysisResponse | SaveResponse | CollectionsResponse | ErrorResponse
