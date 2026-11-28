import { createAvatar } from '@dicebear/core'
import { create, meta, schema, type Options } from '@dicebear/adventurer'
import type { AvatarSpec } from './avatar-spec'

export type { AvatarSpec }

const style = { create, meta, schema }

const LONG_HAIR: NonNullable<Options['hair']> = [
  'long01',
  'long04',
  'long08',
  'long12',
  'long16',
  'long20',
  'long24',
]
const SHORT_HAIR: NonNullable<Options['hair']> = [
  'short01',
  'short04',
  'short07',
  'short10',
  'short13',
  'short16',
  'short19',
]
const WARM_MOUTH: NonNullable<Options['mouth']> = ['variant01', 'variant02', 'variant05', 'variant08']
const HARD_MOUTH: NonNullable<Options['mouth']> = ['variant22', 'variant24', 'variant26', 'variant28']
const STILL_MOUTH: NonNullable<Options['mouth']> = ['variant10', 'variant12', 'variant14', 'variant16']

function hueHex(hue: number): string {
  const h = ((hue % 360) + 360) % 360
  const s = 0.28
  const l = 0.22
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    const value = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * value)
      .toString(16)
      .padStart(2, '0')
  }
  return `${channel(0)}${channel(8)}${channel(4)}`
}

/** A unique face from the character's own record. Drawn locally, no image service. */
export function avatarSvg(spec: AvatarSpec): string {
  const hair = spec.office === 'queen' || spec.office.includes('bishop') ? LONG_HAIR : SHORT_HAIR
  const mouth =
    spec.mood === 'happy' ? WARM_MOUTH : spec.mood === 'angry' || spec.mood === 'furious' ? HARD_MOUTH : STILL_MOUTH
  return createAvatar(style, {
    seed: spec.id,
    size: 128,
    radius: 12,
    randomizeIds: false,
    backgroundColor: [hueHex(spec.hue)],
    backgroundType: ['solid'],
    hair,
    hairProbability: 100,
    mouth,
    features: spec.scars > 0 ? ['freckles', 'birthmark'] : ['blush'],
    featuresProbability: spec.scars > 0 ? 100 : 40,
    glassesProbability: spec.office.includes('bishop') ? 80 : 15,
    earringsProbability: spec.office === 'queen' ? 70 : 0,
  }).toString()
}
