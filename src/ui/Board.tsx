import { Chess, type Square } from 'chess.js'
import { useEffect, useRef, useState } from 'react'
import {
  AmbientLight,
  BackSide,
  DataTexture,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const STEP = 0.05788808
const ORIGIN = -0.202608287
const PIECE_Y = 0.017392656

const HOME: Record<string, { square: string; color: 'w' | 'b'; type: string }> = {
  piece_rook_white_02: { square: 'a1', color: 'w', type: 'r' },
  piece_knight_white_02: { square: 'b1', color: 'w', type: 'n' },
  piece_bishop_white_02: { square: 'c1', color: 'w', type: 'b' },
  piece_queen_white: { square: 'd1', color: 'w', type: 'q' },
  piece_king_white: { square: 'e1', color: 'w', type: 'k' },
  piece_bishop_white_01: { square: 'f1', color: 'w', type: 'b' },
  piece_knight_white_01: { square: 'g1', color: 'w', type: 'n' },
  piece_rook_white_01: { square: 'h1', color: 'w', type: 'r' },
  piece_pawn_white_08: { square: 'a2', color: 'w', type: 'p' },
  piece_pawn_white_07: { square: 'b2', color: 'w', type: 'p' },
  piece_pawn_white_06: { square: 'c2', color: 'w', type: 'p' },
  piece_pawn_white_05: { square: 'd2', color: 'w', type: 'p' },
  piece_pawn_white_04: { square: 'e2', color: 'w', type: 'p' },
  piece_pawn_white_03: { square: 'f2', color: 'w', type: 'p' },
  piece_pawn_white_02: { square: 'g2', color: 'w', type: 'p' },
  piece_pawn_white_01: { square: 'h2', color: 'w', type: 'p' },
  piece_rook_black_01: { square: 'a8', color: 'b', type: 'r' },
  piece_knight_black_01: { square: 'b8', color: 'b', type: 'n' },
  piece_bishop_black_01: { square: 'c8', color: 'b', type: 'b' },
  piece_queen_black: { square: 'd8', color: 'b', type: 'q' },
  piece_king_black: { square: 'e8', color: 'b', type: 'k' },
  piece_bishop_black_02: { square: 'f8', color: 'b', type: 'b' },
  piece_knight_black_02: { square: 'g8', color: 'b', type: 'n' },
  piece_rook_black_02: { square: 'h8', color: 'b', type: 'r' },
  piece_pawn_black_01: { square: 'a7', color: 'b', type: 'p' },
  piece_pawn_black_02: { square: 'b7', color: 'b', type: 'p' },
  piece_pawn_black_03: { square: 'c7', color: 'b', type: 'p' },
  piece_pawn_black_04: { square: 'd7', color: 'b', type: 'p' },
  piece_pawn_black_05: { square: 'e7', color: 'b', type: 'p' },
  piece_pawn_black_06: { square: 'f7', color: 'b', type: 'p' },
  piece_pawn_black_07: { square: 'g7', color: 'b', type: 'p' },
  piece_pawn_black_08: { square: 'h7', color: 'b', type: 'p' },
}

type Actor = {
  mesh: Object3D
  color: 'w' | 'b'
  type: string
  square: string
  template: boolean
  x0: number
  y0: number
  z0: number
  x1: number
  y1: number
  z1: number
  t0: number
  dur: number
}

const MOVE_MS = 2200
const PIECE_SCALE = 0.68

function squareVector(square: string) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return { x: ORIGIN + file * STEP, y: PIECE_Y, z: ORIGIN + rank * STEP }
}

function squareAt(x: number, z: number): string {
  const file = Math.round((x - ORIGIN) / STEP)
  const rank = Math.round((z - ORIGIN) / STEP)
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return ''
  return `${'abcdefgh'[file]}${rank + 1}`
}

function toonRamp(): DataTexture {
  const data = new Uint8Array([18, 18, 22, 255, 255, 255, 255, 255])
  const texture = new DataTexture(data, 2, 1)
  texture.magFilter = NearestFilter
  texture.minFilter = NearestFilter
  texture.needsUpdate = true
  return texture
}

function toonify(root: Object3D, tone: number, ink: number, weight: number, ramp: DataTexture) {
  const meshes: Mesh[] = []
  root.traverse((child) => {
    if (child instanceof Mesh) meshes.push(child)
  })
  for (const child of meshes) {
    child.material = new MeshToonMaterial({ color: tone, gradientMap: ramp })
    const shell = new Mesh(child.geometry, new MeshBasicMaterial({ color: ink, side: BackSide }))
    shell.scale.setScalar(weight)
    shell.raycast = () => undefined
    child.add(shell)
  }
}

function piecesOn(fen: string) {
  const chess = new Chess(fen)
  const list: { color: 'w' | 'b'; type: string; square: string }[] = []
  for (const file of 'abcdefgh') {
    for (const rank of '12345678') {
      const square = `${file}${rank}`
      const piece = chess.get(square as Square)
      if (piece) list.push({ color: piece.color, type: piece.type, square })
    }
  }
  return list
}

function stepBetween(before: string, after: string) {
  if (!before || before === after) return null
  let chess: Chess
  try {
    chess = new Chess(before)
  } catch {
    return null
  }
  for (const move of chess.moves({ verbose: true })) {
    try {
      const next = new Chess(before)
      const played = next.move(move)
      if (played && next.fen() === after) return { from: move.from, to: move.to }
    } catch {
      continue
    }
  }
  return null
}

function squareDist(from: string, to: string) {
  if (!from || !to) return 100
  const file = from.charCodeAt(0) - to.charCodeAt(0)
  const rank = Number(from[1]) - Number(to[1])
  return file * file + rank * rank
}

function blankActor(mesh: Object3D, color: 'w' | 'b', type: string, square: string, template: boolean): Actor {
  return {
    mesh,
    color,
    type,
    square,
    template,
    x0: mesh.position.x,
    y0: mesh.position.y,
    z0: mesh.position.z,
    x1: mesh.position.x,
    y1: mesh.position.y,
    z1: mesh.position.z,
    t0: 0,
    dur: 0,
  }
}

function park(actor: Actor, square: string, animate: boolean, now: number) {
  const at = squareVector(square)
  const born = actor.square === ''
  const same = actor.square === square
  actor.square = square
  actor.mesh.visible = true
  actor.mesh.userData.square = square
  if (same) return
  if (!animate || born) {
    actor.mesh.position.set(at.x, at.y, at.z)
    actor.x0 = actor.x1 = at.x
    actor.y0 = actor.y1 = at.y
    actor.z0 = actor.z1 = at.z
    actor.t0 = now
    actor.dur = 0
    return
  }
  actor.x0 = actor.mesh.position.x
  actor.y0 = actor.mesh.position.y
  actor.z0 = actor.mesh.position.z
  actor.x1 = at.x
  actor.y1 = at.y
  actor.z1 = at.z
  actor.t0 = now
  actor.dur = MOVE_MS
}

export function Board({
  fen,
  selected,
  marks,
  disabled,
  onSquare,
}: {
  fen: string
  selected: string
  marks: string[]
  disabled: boolean
  onSquare: (square: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef({ fen, selected, marks, disabled, onSquare })
  view.current = { fen, selected, marks, disabled, onSquare }
  const [locked, setLocked] = useState(false)
  const [radius, setRadius] = useState(1.52)
  const cameraState = useRef({ radius: 1.52, locked: false })
  cameraState.current = { radius, locked }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = NoToneMapping
    renderer.outputColorSpace = SRGBColorSpace
    const scene = new Scene()
    const camera = new PerspectiveCamera(36, 1, 0.01, 20)
    const ramp = toonRamp()
    scene.add(new AmbientLight(0xffffff, 0.22))
    const sun = new DirectionalLight(0xffffff, 2.1)
    sun.position.set(0.35, 2.4, -0.45)
    scene.add(sun)
    const lightSquare = new MeshToonMaterial({ color: 0xf4f4f4, gradientMap: ramp })
    const darkSquare = new MeshToonMaterial({ color: 0x1a1a1a, gradientMap: ramp })
    for (let file = 0; file < 8; file += 1) {
      for (let rank = 0; rank < 8; rank += 1) {
        const tile = new Mesh(new PlaneGeometry(STEP * 0.98, STEP * 0.98), (file + rank) % 2 === 0 ? darkSquare : lightSquare)
        tile.rotation.x = -Math.PI / 2
        tile.position.set(ORIGIN + file * STEP, 0.02, ORIGIN + rank * STEP)
        tile.name = 'board'
        scene.add(tile)
      }
    }
    const tint = new MeshBasicMaterial({ color: 0x1a73e8, transparent: true, opacity: 0.35, depthWrite: false })
    const goal = new MeshBasicMaterial({ color: 0xf9ab00, transparent: true, opacity: 0.55, depthWrite: false })
    const dot = new MeshBasicMaterial({ color: 0x188038, transparent: true, opacity: 0.45, depthWrite: false })
    const plates: Mesh[] = []
    const plateGeo = new PlaneGeometry(STEP * 0.92, STEP * 0.92)
    for (let i = 0; i < 20; i += 1) {
      const plate = new Mesh(plateGeo, tint)
      plate.rotation.x = -Math.PI / 2
      plate.visible = false
      scene.add(plate)
      plates.push(plate)
    }
    const actors: Actor[] = []
    let yaw = Math.PI
    let pitch = 0.62
    let shownRadius = cameraState.current.radius
    let lastTick = performance.now()
    let frame = 0
    let alive = true

    const placeCamera = () => {
      const distance = shownRadius
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * distance,
        0.16 + Math.sin(pitch) * distance * 0.72,
        Math.cos(yaw) * Math.cos(pitch) * distance,
      )
      camera.lookAt(0, 0.02, 0)
    }

    let placedFen = ''

    const paintMarks = () => {
      const current = view.current
      let chess: Chess | null = null
      try {
        chess = new Chess(current.fen)
      } catch {
        chess = null
      }
      const targets = new Set<string>()
      if (chess && current.selected && !current.disabled) {
        for (const move of chess.moves({ square: current.selected as Square, verbose: true })) targets.add(move.to)
      }
      const spots: { square: string; kind: 'select' | 'hint' | 'target' }[] = []
      if (current.selected) spots.push({ square: current.selected, kind: 'select' })
      for (const square of current.marks) spots.push({ square, kind: 'hint' })
      for (const square of targets) spots.push({ square, kind: 'target' })
      plates.forEach((plate) => {
        plate.visible = false
      })
      spots.slice(0, plates.length).forEach((spot, index) => {
        const plate = plates[index]
        if (!plate) return
        const at = squareVector(spot.square)
        plate.position.set(at.x, 0.028, at.z)
        plate.material = spot.kind === 'hint' ? goal : spot.kind === 'target' ? dot : tint
        plate.visible = true
      })
    }

    const mintQueen = (color: 'w' | 'b', now: number) => {
      const source = actors.find((item) => item.template && item.color === color && item.type === 'q')
      if (!source) return undefined
      const mesh = source.mesh.clone(true)
      mesh.visible = true
      scene.add(mesh)
      const actor = blankActor(mesh, color, 'q', '', false)
      actor.t0 = now
      actors.push(actor)
      return actor
    }

    const reposition = (fen: string, previous: string, animate: boolean, now: number) => {
      let needed: { color: 'w' | 'b'; type: string; square: string }[]
      try {
        needed = piecesOn(fen)
      } catch {
        return
      }
      const step = animate ? stepBetween(previous, fen) : null
      const used = new Set<Actor>()
      if (step) {
        const mover = actors.find((item) => !item.template && item.square === step.from)
        const dest = needed.find((spec) => spec.square === step.to)
        if (mover && dest && mover.color === dest.color && mover.type === dest.type) {
          used.add(mover)
          park(mover, dest.square, true, now)
        } else if (mover && dest && mover.color === dest.color && dest.type === 'q') {
          const queen =
            actors.find((item) => !item.template && !item.square && item.color === dest.color && item.type === 'q') ??
            mintQueen(dest.color, now)
          if (queen) {
            queen.mesh.position.copy(mover.mesh.position)
            queen.square = step.from
            used.add(queen)
            park(queen, dest.square, true, now)
          }
        }
      }
      const open: { color: 'w' | 'b'; type: string; square: string }[] = []
      for (const spec of needed) {
        if ([...used].some((item) => item.square === spec.square)) continue
        const stay = actors.find(
          (item) => !item.template && !used.has(item) && item.square === spec.square && item.color === spec.color && item.type === spec.type,
        )
        if (!stay) {
          open.push(spec)
          continue
        }
        used.add(stay)
        if (!animate) {
          const at = squareVector(spec.square)
          stay.mesh.position.set(at.x, at.y, at.z)
          stay.x0 = stay.x1 = at.x
          stay.y0 = stay.y1 = at.y
          stay.z0 = stay.z1 = at.z
          stay.dur = 0
          stay.mesh.visible = true
          stay.mesh.userData.square = spec.square
        }
      }
      for (const spec of open) {
        const pool = actors.filter((item) => !item.template && !used.has(item) && item.color === spec.color && item.type === spec.type)
        pool.sort((a, b) => squareDist(a.square, spec.square) - squareDist(b.square, spec.square))
        let actor: Actor | undefined = pool.find((item) => item.square) ?? pool[0]
        if (!actor && spec.type === 'q') actor = mintQueen(spec.color, now)
        if (!actor) continue
        used.add(actor)
        park(actor, spec.square, animate, now)
      }
      for (const actor of actors) {
        if (actor.template || used.has(actor)) continue
        actor.mesh.visible = false
        actor.square = ''
        actor.mesh.userData.square = ''
      }
    }

    const resize = () => {
      const width = canvas.clientWidth || 640
      const height = canvas.clientHeight || 640
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(1, height)
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)

    const loader = new GLTFLoader()
    loader.load('/chess-set.glb', (gltf) => {
      if (!alive) return
      scene.add(gltf.scene)
      gltf.scene.traverse((node) => {
        const home = HOME[node.name]
        if (home) {
          node.userData.square = home.square
          if (home.color === 'b') node.rotation.y = Math.PI
          toonify(node, home.color === 'w' ? 0xf4f4f4 : 0x3a3a3a, home.color === 'w' ? 0x000000 : 0xffffff, home.color === 'w' ? 1.12 : 1.2, ramp)
          node.scale.multiplyScalar(PIECE_SCALE)
          actors.push(blankActor(node, home.color, home.type, home.square, false))
          if (home.type === 'q') {
            const spare = node.clone(true)
            spare.visible = false
            spare.traverse((child) => {
              child.raycast = () => undefined
            })
            scene.add(spare)
            actors.push(blankActor(spare, home.color, 'q', '', true))
          }
          return
        }
        if (node.name !== 'board' || !(node instanceof Mesh)) return
        node.material = new MeshToonMaterial({ color: 0x2a2a2a, gradientMap: ramp })
      })
      reposition(view.current.fen, '', false, performance.now())
      placedFen = view.current.fen
    })

    const raycaster = new Raycaster()
    let pointer = 0
    let drag = false
    const start = new Vector2()
    const onDown = (event: PointerEvent) => {
      pointer = event.pointerId
      drag = false
      start.set(event.clientX, event.clientY)
      canvas.setPointerCapture(pointer)
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointer || !canvas.hasPointerCapture(pointer)) return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (cameraState.current.locked) return
      if (!drag && dx * dx + dy * dy < 16) return
      drag = true
      start.set(event.clientX, event.clientY)
      yaw -= dx * 0.008
      pitch = Math.min(1.2, Math.max(0.35, pitch + dy * 0.005))
    }
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return
      canvas.releasePointerCapture(pointer)
      pointer = 0
      if (drag || view.current.disabled) return
      const rect = canvas.getBoundingClientRect()
      const ndc = new Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObjects(scene.children, true)[0]
      if (!hit) return
      let square = ''
      let node: Object3D | null = hit.object
      while (node) {
        if (typeof node.userData.square === 'string' && node.userData.square) {
          square = node.userData.square
          break
        }
        if (node.name === 'board') {
          square = squareAt(hit.point.x, hit.point.z)
          break
        }
        node = node.parent
      }
      if (!square) square = squareAt(hit.point.x, hit.point.z)
      if (square) view.current.onSquare(square)
    }
    const onWheel = (event: WheelEvent) => {
      if (!event.shiftKey || event.deltaY === 0) return
      event.preventDefault()
      const step = event.deltaY * 0.00035
      setRadius((value) => Math.min(2.1, Math.max(0.9, value + step)))
    }

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    observer.observe(canvas)
    resize()
    placeCamera()

    const tick = (now: number) => {
      if (!alive) return
      const dt = Math.min(0.05, (now - lastTick) / 1000)
      lastTick = now
      const ease = 1 - Math.exp(-dt / 0.48)
      shownRadius += (cameraState.current.radius - shownRadius) * ease
      if (actors.length > 0 && view.current.fen !== placedFen) {
        const animate = placedFen !== ''
        reposition(view.current.fen, placedFen, animate, now)
        placedFen = view.current.fen
      }
      paintMarks()
      for (const actor of actors) {
        if (!actor.mesh.visible || actor.template) continue
        const u = actor.dur <= 0 ? 1 : Math.min(1, (now - actor.t0) / actor.dur)
        const s = u * u * (3 - 2 * u)
        const arc = Math.sin(Math.PI * u) * (actor.type === 'n' ? 0.06 : 0.018)
        actor.mesh.position.set(
          actor.x0 + (actor.x1 - actor.x0) * s,
          actor.y0 + (actor.y1 - actor.y0) * s + arc,
          actor.z0 + (actor.z1 - actor.z0) * s,
        )
      }
      placeCamera()
      renderer.render(scene, camera)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      alive = false
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('wheel', onWheel)
      renderer.dispose()
    }
  }, [])

  return (
    <div className="board-frame">
      <div className="board-zoom">
        <button type="button" aria-label="Zoom out" onClick={() => setRadius((value) => Math.min(2.1, Math.round((value + 0.12) * 100) / 100))}>
          −
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => setRadius((value) => Math.max(0.9, Math.round((value - 0.12) * 100) / 100))}>
          +
        </button>
      </div>
      <button
        type="button"
        className={locked ? 'board-lock primary' : 'board-lock'}
        aria-pressed={locked}
        onClick={() => setLocked((value) => !value)}
      >
        {locked ? 'Locked' : 'Lock'}
      </button>
      <canvas ref={canvasRef} className="board-view" aria-label="Chessboard" />
    </div>
  )
}
