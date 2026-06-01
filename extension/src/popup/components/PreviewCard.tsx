import React from 'react'
import type { AnalysisResult } from '../../background/analyze'

interface Props {
  result: AnalysisResult
  loading?: boolean
}

export function PreviewCard({ result, loading }: Props) {
  if (loading) {
    return (
      <div className="flex flex-col gap-2 p-3">
        <div className="h-4 bg-panel rounded animate-pulse w-3/4" />
        <div className="h-3 bg-panel rounded animate-pulse w-full" />
        <div className="h-3 bg-panel rounded animate-pulse w-2/3" />
      </div>
    )
  }

  return (
    <div className="flex gap-3 p-3">
      {result.image && (
        <img
          src={result.image}
          alt=""
          className="w-16 h-12 object-cover rounded flex-shrink-0"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
        />
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          {result.favicon && (
            <img src={result.favicon} alt="" className="w-3.5 h-3.5 flex-shrink-0"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} />
          )}
          <span className="text-xs text-muted truncate">
            {result.platform || result.domain}
          </span>
        </div>
        <p className="text-sm font-medium text-text leading-snug line-clamp-2">
          {result.title}
        </p>
        {result.description && (
          <p className="text-xs text-muted mt-0.5 line-clamp-2 leading-relaxed">
            {result.description}
          </p>
        )}
      </div>
    </div>
  )
}
