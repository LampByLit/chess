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

type Actor = { mesh: Object3D; color: 'w' | 'b'; type: string; square: string; template: boolean }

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

function toonify(root: Object3D, tone: number, ramp: DataTexture) {
  root.traverse((child) => {
    if (!(child instanceof Mesh)) return
    child.material = new MeshToonMaterial({ color: tone, gradientMap: ramp })
    const shell = new Mesh(child.geometry, new MeshBasicMaterial({ color: 0x0a0a0a, side: BackSide }))
    shell.scale.setScalar(1.05)
    shell.raycast = () => undefined
    child.add(shell)
  })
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
    let frame = 0
    let alive = true

    const placeCamera = () => {
      const distance = cameraState.current.radius
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * distance,
        0.16 + Math.sin(pitch) * distance * 0.72,
        Math.cos(yaw) * Math.cos(pitch) * distance,
      )
      camera.lookAt(0, 0.02, 0)
    }

    const paint = () => {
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
      if (!chess) return
      const needed = piecesOn(current.fen)
      const used = new Set<Actor>()
      for (const spec of needed) {
        let actor = actors.find((item) => !used.has(item) && item.color === spec.color && item.type === spec.type && item.square === spec.square)
        if (!actor) {
          actor = actors.find((item) => !used.has(item) && item.color === spec.color && item.type === spec.type)
        }
        if (!actor && spec.type === 'q') {
          const queen = actors.find((item) => item.template && item.color === spec.color && item.type === 'q')
          if (queen) {
            const mesh = queen.mesh.clone(true)
            scene.add(mesh)
            actor = { mesh, color: spec.color, type: 'q', square: '', template: false }
            actors.push(actor)
          }
        }
        if (!actor) continue
        used.add(actor)
        actor.square = spec.square
        actor.mesh.visible = true
        actor.mesh.userData.square = spec.square
        const at = squareVector(spec.square)
        actor.mesh.userData.tx = at.x
        actor.mesh.userData.ty = at.y
        actor.mesh.userData.tz = at.z
      }
      for (const actor of actors) {
        if (used.has(actor)) continue
        actor.mesh.visible = false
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
          toonify(node, home.color === 'w' ? 0xf7f7f7 : 0x141414, ramp)
          actors.push({ mesh: node, color: home.color, type: home.type, square: home.square, template: true })
          return
        }
        if (node.name !== 'board' || !(node instanceof Mesh)) return
        node.material = new MeshToonMaterial({ color: 0x2a2a2a, gradientMap: ramp })
      })
      paint()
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

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    observer.observe(canvas)
    resize()
    placeCamera()

    let last = performance.now()
    const tick = (now: number) => {
      if (!alive) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      paint()
      for (const actor of actors) {
        if (!actor.mesh.visible) continue
        const tx = Number(actor.mesh.userData.tx)
        const ty = Number(actor.mesh.userData.ty)
        const tz = Number(actor.mesh.userData.tz)
        if (!Number.isFinite(tx)) continue
        const rate = 1 - Math.exp(-10 * dt)
        actor.mesh.position.x += (tx - actor.mesh.position.x) * rate
        actor.mesh.position.y += (ty - actor.mesh.position.y) * rate
        actor.mesh.position.z += (tz - actor.mesh.position.z) * rate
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
