import React from 'react'
import type { Collection } from '@app/interfaces/interfaces'

interface Props {
  collections: Collection[]
  value: string | null
  onChange: (id: string | null) => void
}

export function CollectionPicker({ collections, value, onChange }: Props) {
  return (
    <select
      value={value ?? ''}
      onChange={e => onChange(e.target.value || null)}
      className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-line bg-canvas text-text focus:outline-none focus:border-accent"
    >
      <option value="">No collection</option>
      {collections.map(col => (
        <option key={col.id} value={col.id}>{col.name}</option>
      ))}
    </select>
  )
}
