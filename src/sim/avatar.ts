import { createAvatar } from '@dicebear/core'
import { create, meta, schema, type Options } from '@dicebear/adventurer'
import type { AvatarSpec } from './avatar-spec'

export type { AvatarSpec }

const style = { create, meta, schema }

const WARM_MOUTH: NonNullable<Options['mouth']> = ['variant01', 'variant02', 'variant05', 'variant08', 'variant10']
const HARD_MOUTH: NonNullable<Options['mouth']> = ['variant22', 'variant24', 'variant26', 'variant28', 'variant30']
const SKIN: NonNullable<Options['skinColor']> = [
  'f2d3b1',
  'ffdbac',
  'e0ac69',
  'c68642',
  'ecad80',
  '8d5524',
  '9e5622',
  '763900',
  '6b3e26',
  'd4a574',
]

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

function faceHue(seed: string, house: number): number {
  let mix = house
  for (let i = 0; i < seed.length; i += 1) mix = (mix * 33 + seed.charCodeAt(i)) % 360
  return mix
}

/** A face drawn from this reign and this person. The same record always draws the same face. */
export function avatarSvg(spec: AvatarSpec): string {
  const seed = `${spec.reignSeed}:${spec.id}:${spec.name}`
  const mood = spec.mood === 'happy' ? WARM_MOUTH : spec.mood === 'angry' || spec.mood === 'furious' ? HARD_MOUTH : undefined
  return createAvatar(style, {
    seed,
    size: 128,
    radius: 12,
    randomizeIds: false,
    backgroundColor: [hueHex(faceHue(seed, spec.hue))],
    backgroundType: ['solid'],
    skinColor: SKIN,
    hairProbability: 100,
    ...(mood ? { mouth: mood } : {}),
    featuresProbability: spec.scars > 0 ? 100 : 40,
    glassesProbability: 20,
    earringsProbability: 25,
  }).toString()
}
