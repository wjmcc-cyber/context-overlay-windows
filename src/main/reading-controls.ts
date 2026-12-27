export function normalizeChatZoom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Expected a numeric chat zoom.')
  return Math.min(200, Math.max(75, Math.round(value)))
}

export interface ReadingKey {
  type: string
  key: string
  control: boolean
  shift: boolean
  alt: boolean
  meta: boolean
  isAutoRepeat: boolean
  isComposing: boolean
}

export function readingAction(input: ReadingKey, settings: boolean): 'settings' | 'chat' | 'larger' | 'smaller' | 'reset' | null {
  if (input.type !== 'keyDown' || input.isComposing || input.alt || input.meta) return null
  if (!input.control && !input.shift && input.key === 'F6' && !input.isAutoRepeat) return settings ? 'chat' : 'settings'
  if (!input.control) return null
  if (!input.shift && input.key === ',' && !input.isAutoRepeat) return 'settings'
  if (input.key === '+' || input.key === '=') return 'larger'
  if (!input.shift && input.key === '-') return 'smaller'
  if (!input.shift && input.key === '0') return 'reset'
  return null
}
