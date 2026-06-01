import React from 'react'

interface Props {
  children: React.ReactNode
  onClick?: () => void
  variant?: 'primary' | 'ghost'
  disabled?: boolean
  className?: string
}

export function Button({ children, onClick, variant = 'primary', disabled, className = '' }: Props) {
  const base = 'inline-flex items-center justify-center rounded-lg text-sm font-medium transition-colors focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5'
  const variants = {
    primary: 'bg-accent text-white hover:bg-accent2',
    ghost: 'text-muted hover:bg-panel hover:text-text',
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  )
}
