export interface AvatarSpec {
  id: string
  hue: number
  office: string
  mood: string
  scars: number
}

function hashString(value: string): number {
  let h = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function ink(n: number, shift: number): string {
  const channel = (n >> shift) & 255
  return channel.toString(16).padStart(2, '0')
}

/** A crude unique portrait drawn from the character's own record. No network, no model. */
export function avatarSvg(spec: AvatarSpec): string {
  const n = hashString(`${spec.id}|${spec.office}|${spec.mood}|${spec.scars}`)
  const skin = `#${ink(n, 0)}${ink(n >> 3, 8)}${ink(n >> 5, 4)}`
  const cloth = `hsl(${spec.hue} 42% ${32 + (n % 18)}%)`
  const ground = `hsl(${(spec.hue + 40) % 360} 28% 18%)`
  const eye = spec.mood === 'furious' || spec.mood === 'angry' ? '#3a1210' : '#1b1714'
  const mouth =
    spec.mood === 'happy'
      ? 'M24 42 Q32 48 40 42'
      : spec.mood === 'furious' || spec.mood === 'angry'
        ? 'M24 46 Q32 40 40 46'
        : 'M26 44 H38'
  const mark = spec.office.includes('rook')
    ? '<rect x="26" y="8" width="12" height="8" fill="#e6d3a1"/><rect x="24" y="14" width="16" height="4" fill="#e6d3a1"/>'
    : spec.office.includes('bishop')
      ? '<polygon points="32,6 38,18 26,18" fill="#e6d3a1"/>'
      : spec.office.includes('knight')
        ? '<path d="M24 18 L34 8 L40 18 Z" fill="#e6d3a1"/>'
        : spec.office === 'queen'
          ? '<circle cx="32" cy="10" r="3" fill="#e6d3a1"/><polygon points="22,18 32,8 42,18" fill="#e6d3a1"/>'
          : spec.office === 'king'
            ? '<rect x="30" y="6" width="4" height="12" fill="#e6d3a1"/><rect x="26" y="10" width="12" height="4" fill="#e6d3a1"/>'
            : '<circle cx="32" cy="14" r="4" fill="#c4b49a"/>'
  const freckles = Array.from({ length: spec.scars + (n % 3) }, (_, i) => {
    const x = 22 + ((n >> (i + 1)) % 20)
    const y = 30 + ((n >> (i + 3)) % 10)
    return `<circle cx="${x}" cy="${y}" r="1" fill="#6a3b32"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
    <rect width="64" height="64" fill="${ground}"/>
    <rect x="0" y="48" width="64" height="16" fill="${cloth}"/>
    <circle cx="32" cy="34" r="14" fill="${skin}"/>
    ${mark}
    <rect x="24" y="32" width="4" height="4" fill="${eye}"/>
    <rect x="36" y="32" width="4" height="4" fill="${eye}"/>
    <path d="${mouth}" stroke="#3a241c" stroke-width="1.5" fill="none"/>
    ${freckles}
    <rect x="0" y="0" width="6" height="64" fill="${cloth}"/>
  </svg>`
}
