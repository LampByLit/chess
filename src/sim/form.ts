/** Small tag renderer in the spirit of History Generator's Form templates. */
export function renderTemplate(
  template: string,
  ctx: Record<string, string>,
  roll: () => number,
): string {
  return template.replace(/<([^<>]+)>/g, (_, raw: string) => {
    if (raw.includes('|')) {
      const options = raw.split('|')
      const index = Math.min(options.length - 1, Math.floor(roll() * options.length))
      return options[index] ?? ''
    }
    return ctx[raw] ?? ''
  })
}
