export function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

export function trimWords(text: string, max: number): string {
  if (max <= 0) return ''
  const parts = text.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= max) return parts.join(' ')
  return parts.slice(0, max).join(' ')
}
