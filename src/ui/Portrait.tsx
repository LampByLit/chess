import { avatarSvg, type AvatarSpec } from '../sim/avatar'

export function Portrait({ spec }: { spec: AvatarSpec }) {
  return <div className="portrait" dangerouslySetInnerHTML={{ __html: avatarSvg(spec) }} />
}
