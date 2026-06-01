import React, { useState, KeyboardEvent } from 'react'

interface Props {
  value: string[]
  onChange: (tags: string[]) => void
}

export function TagInput({ value, onChange }: Props) {
  const [input, setInput] = useState('')

  function addTag(raw: string) {
    const tag = raw.trim().toLowerCase().replace(/\s+/g, '-')
    if (tag && !value.includes(tag)) onChange([...value, tag])
    setInput('')
  }

  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTag(input)
    }
    if (e.key === 'Backspace' && !input && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  function removeTag(tag: string) {
    onChange(value.filter(t => t !== tag))
  }

  return (
    <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5 rounded-lg border border-line bg-canvas focus-within:border-accent min-h-[34px]">
      {value.map(tag => (
        <span key={tag} className="flex items-center gap-0.5 bg-accent-soft text-accent text-xs px-1.5 py-0.5 rounded">
          {tag}
          <button onClick={() => removeTag(tag)} className="ml-0.5 text-muted hover:text-text leading-none">×</button>
        </span>
      ))}
      <input
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={handleKey}
        onBlur={() => { if (input.trim()) addTag(input) }}
        placeholder={value.length === 0 ? 'Add tags…' : ''}
        className="flex-1 min-w-[60px] text-xs bg-transparent outline-none text-text placeholder:text-faint"
      />
    </div>
  )
}
