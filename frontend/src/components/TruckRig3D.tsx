import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RISK_COLORS } from '../lib/riskColors'
import { getRigConfiguration } from '../lib/rigConfig'

interface TruckRig3DProps {
  truckLengthFt: number
  loadWeightLb: number
  frameless?: boolean
  compact?: boolean
}

function getLoadAccentHex(loadWeightLb: number): number {
  if (loadWeightLb > 40_000) return 0xef4444
  if (loadWeightLb > 30_000) return 0xf97316
  return 0x2563eb
}

function createTrailerPanelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(0, 0, c.width, c.height)

  for (let x = 0; x < c.width; x += 64) {
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(x, 0, 2, c.height)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x + 2, 0, 2, c.height)
    ctx.fillStyle = '#94a3b8'
    for (let y = 18; y < c.height - 24; y += 26) {
      ctx.fillRect(x + 6, y, 2, 2)
      ctx.fillRect(x + 58, y, 2, 2)
    }
  }
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(0, 0, c.width, 18)
  ctx.fillRect(0, c.height - 26, c.width, 26)

  for (let x = 0; x < c.width; x += 56) {
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(x, c.height - 20, 32, 10)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(x + 32, c.height - 20, 24, 10)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

function createRearDoorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(0, 0, 512, 512)
  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(18, 22, 232, 464)
  ctx.fillRect(262, 22, 232, 464)
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(250, 18, 12, 472)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 8
  ctx.strokeRect(18, 22, 476, 464)
  ctx.fillStyle = '#64748b'
  for (const y of [68, 186, 304, 422]) {
    ctx.fillRect(10, y, 24, 16)
    ctx.fillRect(478, y, 24, 16)
  }
  for (let x = 22; x < 490; x += 52) {
    ctx.fillStyle = '#dc2626'
    ctx.fillRect(x, 468, 30, 12)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x + 30, 468, 22, 12)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createCommercialWheel(
  tireRadius: number,
  tireWidth: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  hubMat: THREE.Material,
  darkSteelMat: THREE.Material,
  isSteer: boolean,
): THREE.Group {
  const group = new THREE.Group()
  const hw = tireWidth / 2
  const innerR = tireRadius * 0.56

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(innerR, -hw * 0.88),
    new THREE.Vector2(tireRadius * 0.78, -hw * 1.02),
    new THREE.Vector2(tireRadius * 0.94, -hw * 0.96),
    new THREE.Vector2(tireRadius, -hw * 0.78),
    new THREE.Vector2(tireRadius, -hw * 0.36),
    new THREE.Vector2(tireRadius * 0.985, -hw * 0.3),
    new THREE.Vector2(tireRadius, -hw * 0.22),
    new THREE.Vector2(tireRadius, hw * 0.22),
    new THREE.Vector2(tireRadius * 0.985, hw * 0.3),
    new THREE.Vector2(tireRadius, hw * 0.36),
    new THREE.Vector2(tireRadius, hw * 0.78),
    new THREE.Vector2(tireRadius * 0.94, hw * 0.96),
    new THREE.Vector2(tireRadius * 0.78, hw * 1.02),
    new THREE.Vector2(innerR, hw * 0.88),
  ]

  const tireGeo = new THREE.LatheGeometry(profile, 32)
  tireGeo.rotateX(Math.PI / 2)
  const tireMesh = new THREE.Mesh(tireGeo, tireMat)
  tireMesh.castShadow = true
  tireMesh.receiveShadow = true
  group.add(tireMesh)

  const rimProfile: THREE.Vector2[] = isSteer
    ? [
        new THREE.Vector2(0.08, hw * 0.28),
        new THREE.Vector2(innerR * 0.52, hw * 0.36),
        new THREE.Vector2(innerR * 0.78, hw * 0.16),
        new THREE.Vector2(innerR * 0.94, hw * 0.66),
        new THREE.Vector2(innerR * 1.03, hw * 0.78),
        new THREE.Vector2(innerR * 1.03, -hw * 0.78),
        new THREE.Vector2(innerR * 0.88, -hw * 0.62),
      ]
    : [
        new THREE.Vector2(0.08, hw * 0.08),
        new THREE.Vector2(innerR * 0.48, hw * 0.14),
        new THREE.Vector2(innerR * 0.76, -hw * 0.14),
        new THREE.Vector2(innerR * 0.94, hw * 0.54),
        new THREE.Vector2(innerR * 1.03, hw * 0.78),
        new THREE.Vector2(innerR * 1.03, -hw * 0.78),
      ]

  const rimGeo = new THREE.LatheGeometry(rimProfile, 28)
  rimGeo.rotateX(Math.PI / 2)
  group.add(new THREE.Mesh(rimGeo, rimMat))

  const backing = new THREE.Mesh(
    new THREE.CylinderGeometry(innerR * 0.92, innerR * 0.92, hw * 0.22, 22),
    darkSteelMat,
  )
  backing.rotation.x = Math.PI / 2
  backing.position.z = isSteer ? hw * 0.05 : -hw * 0.18
  group.add(backing)

  const ventGeo = new THREE.CylinderGeometry(tireRadius * 0.068, tireRadius * 0.068, 0.03, 10)
  ventGeo.rotateX(Math.PI / 2)
  const ventZ = isSteer ? hw * 0.27 : hw * 0.02
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const vent = new THREE.Mesh(ventGeo, darkSteelMat)
    vent.position.set(Math.cos(a) * innerR * 0.68, Math.sin(a) * innerR * 0.68, ventZ)
    group.add(vent)
  }

  const lugGeo = new THREE.CylinderGeometry(tireRadius * 0.024, tireRadius * 0.024, 0.045, 6)
  lugGeo.rotateX(Math.PI / 2)
  const lugZ = isSteer ? hw * 0.42 : hw * 0.2
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const lug = new THREE.Mesh(lugGeo, rimMat)
    lug.position.set(Math.cos(a) * innerR * 0.41, Math.sin(a) * innerR * 0.41, lugZ)
    group.add(lug)
  }

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(tireRadius * 0.145, tireRadius * 0.175, isSteer ? 0.16 : 0.26, 18).rotateX(Math.PI / 2),
    hubMat,
  )
  hub.position.z = isSteer ? hw * 0.42 : hw * 0.2
  group.add(hub)

  return group
}

/**
 * Complete axle assembly: steel axle tube, differential pumpkin (for drive axles),
 * air-suspension bags, and either single steer or dual rear tire pairs.
 */
function createFullAxleAssembly(
  x: number,
  isSteer: boolean,
  isDriven: boolean,
  tireRadius: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  hubMat: THREE.Material,
  darkSteelMat: THREE.Material,
  spinList: THREE.Object3D[],
): THREE.Group {
  const axle = new THREE.Group()
  axle.position.set(x, 0, 0)

  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 1.9, 12).rotateX(Math.PI / 2),
    darkSteelMat,
  )
  tube.position.y = tireRadius
  axle.add(tube)

  if (isDriven) {
    // Differential pumpkin center housing
    const diff = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), darkSteelMat)
    diff.position.set(0, tireRadius, 0)
    axle.add(diff)
  }

  // Dual air suspension bags sitting between axle tube and frame rail
  if (!isSteer) {
    for (const z of [-0.52, 0.52]) {
      const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 12), tireMat)
      bag.position.set(0, tireRadius + 0.28, z)
      axle.add(bag)
    }
  }

  for (const side of [-1, 1] as const) {
    const unit = new THREE.Group()
    unit.position.set(0, tireRadius, side * (isSteer ? 1.07 : 0.96))
    const spinGroup = new THREE.Group()

    const outer = createCommercialWheel(tireRadius, 0.29, tireMat, rimMat, hubMat, darkSteelMat, isSteer)
    if (side === -1) outer.rotation.y = Math.PI
    outer.position.z = isSteer ? 0 : side * 0.17
    spinGroup.add(outer)

    if (!isSteer) {
      const inner = createCommercialWheel(tireRadius, 0.29, tireMat, rimMat, hubMat, darkSteelMat, false)
      if (side === 1) inner.rotation.y = Math.PI
      inner.position.z = side * -0.17
      spinGroup.add(inner)
    }

    unit.add(spinGroup)
    spinList.push(spinGroup)
    axle.add(unit)
  }

  return axle
}

export function TruckRig3D({
  truckLengthFt,
  loadWeightLb,
  frameless = false,
  compact = false,
}: TruckRig3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const targetRef = useRef({ lengthFt: truckLengthFt, loadLb: loadWeightLb })
  const [webglError] = useState(() => {
    try {
      const c = document.createElement('canvas')
      return !(c.getContext('webgl2') || c.getContext('webgl'))
    } catch {
      return true
    }
  })

  const config = getRigConfiguration(truckLengthFt)

  useEffect(() => {
    targetRef.current = { lengthFt: truckLengthFt, loadLb: loadWeightLb }
  }, [truckLengthFt, loadWeightLb])

  useEffect(() => {
    const host = hostRef.current
    if (!host || webglError) return

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06
    renderer.setClearColor(0x000000, 0)
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 120)

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.8))
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35)
    keyLight.position.set(12, 18, 12)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.left = -14
    keyLight.shadow.camera.right = 14
    keyLight.shadow.camera.top = 10
    keyLight.shadow.camera.bottom = -10
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0xbfdbfe, 0.6)
    rimLight.position.set(-14, 7, -10)
    scene.add(rimLight)

    // Shadow-catching transparent ground plane so the truck sits directly ON the map!
    const shadowGround = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 16),
      new THREE.ShadowMaterial({ opacity: frameless ? 0.3 : 0.22 }),
    )
    shadowGround.rotation.x = -Math.PI / 2
    shadowGround.receiveShadow = true
    scene.add(shadowGround)

    // Subtle thin dashed road centerline (hidden in frameless map mode so tires rest directly on map)
    const dashes: THREE.Mesh[] = []
    if (!frameless) {
      const dashMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.35 })
      for (let i = -5; i <= 5; i++) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.07), dashMat)
        dash.rotation.x = -Math.PI / 2
        dash.position.set(i * 2.4, 0.005, 0)
        scene.add(dash)
        dashes.push(dash)
      }
    }

    // Materials
    const cabPaintMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.42 })
    const fenderMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48, metalness: 0.2 })
    const archMat = fenderMat.clone()
    archMat.side = THREE.DoubleSide
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.14, metalness: 0.94 })
    const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.28, metalness: 0.78 })
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.45 })
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.88, metalness: 0.04 })
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.92 })
    const redHubMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.55 })
    const amberLightMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 })
    const blueLineMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 })
    const redLineMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfefce8 })
    const accentStripeMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.15 })
    const loadFillMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.15 })

    const trailerSideTex = createTrailerPanelTexture()
    const trailerRearTex = createRearDoorTexture()
    const trailerWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.12 })
    const trailerSideMat = new THREE.MeshStandardMaterial({ map: trailerSideTex, roughness: 0.42, metalness: 0.18 })
    const trailerRearMat = new THREE.MeshStandardMaterial({ map: trailerRearTex, roughness: 0.44, metalness: 0.2 })

    const rigRoot = new THREE.Group()
    scene.add(rigRoot)
    const sprungGroup = new THREE.Group()
    rigRoot.add(sprungGroup)

    const spinWheels: THREE.Object3D[] = []
    const wheelR = 0.5

    // === TRACTOR CAB ===
    const cabGroup = new THREE.Group()
    cabGroup.position.set(3.25, 0, 0)
    sprungGroup.add(cabGroup)

    // Ladder frame rails + crossmembers + driveshaft
    for (const z of [-0.48, 0.48]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 0.12), darkSteelMat)
      rail.position.set(-0.6, 0.72, z)
      rail.castShadow = true
      cabGroup.add(rail)
    }
    for (const cx of [-2.8, -1.9, -0.6, 0.8]) {
      const xmem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.96), darkSteelMat)
      xmem.position.set(cx, 0.72, 0)
      cabGroup.add(xmem)
    }
    const driveshaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.2, 10).rotateZ(Math.PI / 2),
      darkSteelMat,
    )
    driveshaft.position.set(-1.3, 0.54, 0)
    cabGroup.add(driveshaft)

    const cabShape = new THREE.Shape()
    cabShape.moveTo(-1.85, 0.84)
    cabShape.lineTo(2.15, 0.84)
    cabShape.lineTo(2.26, 1.04)
    cabShape.quadraticCurveTo(2.3, 1.62, 1.98, 1.76)
    cabShape.lineTo(0.86, 1.94)
    cabShape.lineTo(0.46, 2.72)
    cabShape.quadraticCurveTo(0.28, 3.38, -0.35, 3.55)
    cabShape.lineTo(-1.82, 3.62)
    cabShape.lineTo(-1.85, 0.84)

    const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
      depth: 2.02,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 4,
    })
    cabGeo.translate(0, 0, -1.01)
    const cabBody = new THREE.Mesh(cabGeo, cabPaintMat)
    cabBody.castShadow = true
    cabBody.receiveShadow = true
    cabGroup.add(cabBody)

    // Proper arched steer wheel fenders over top of each front tire
    for (const sz of [-1, 1]) {
      const archGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.42, 24, 1, true, 0, Math.PI)
      archGeo.rotateZ(Math.PI / 2)
      archGeo.rotateY(Math.PI / 2)
      const arch = new THREE.Mesh(archGeo, archMat)
      arch.position.set(1.51, 0.56, sz * 1.03)
      arch.castShadow = true
      cabGroup.add(arch)
    }

    // Windshield, angled sun-visor eyebrow, wipers & side windows
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 1.88), glassMat)
    ws.position.set(0.68, 2.34, 0)
    ws.rotation.z = 0.46
    cabGroup.add(ws)

    const sunVisor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 2.02), cabPaintMat)
    sunVisor.position.set(0.56, 2.77, 0)
    sunVisor.rotation.z = -0.18
    cabGroup.add(sunVisor)
    const visorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 2.02), chromeMat)
    visorTrim.position.set(0.71, 2.74, 0)
    cabGroup.add(visorTrim)

    // Twin windshield wipers
    for (const wz of [-0.42, 0.36]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.025), fenderMat)
      wiper.position.set(0.84, 2.08, wz)
      wiper.rotation.set(0.28, 0, 0.46)
      cabGroup.add(wiper)
    }

    // Hood-flank air intake canisters & fender spot mirrors
    for (const sz of [-1, 1]) {
      const airCan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.56, 16),
        chromeMat,
      )
      airCan.position.set(0.72, 1.56, sz * 1.12)
      cabGroup.add(airCan)

      const hoodMirrorStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 0.34, 8),
        chromeMat,
      )
      hoodMirrorStem.position.set(1.94, 1.72, sz * 1.06)
      hoodMirrorStem.rotation.x = sz * 0.42
      cabGroup.add(hoodMirrorStem)
      const hoodMirror = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 12, 10),
        chromeMat,
      )
      hoodMirror.scale.set(0.55, 0.9, 1)
      hoodMirror.position.set(1.94, 1.88, sz * 1.18)
      cabGroup.add(hoodMirror)

      // Sleeper entry grab handle
      const grab = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.62, 8),
        chromeMat,
      )
      grab.position.set(-0.42, 1.62, sz * 1.1)
      cabGroup.add(grab)
    }

    for (const sz of [-1, 1]) {
      const doorWin = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 0.05), glassMat)
      doorWin.position.set(0.08, 2.28, sz * 1.08)
      cabGroup.add(doorWin)

      const sleeperWin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.05), glassMat)
      sleeperWin.position.set(-1.12, 2.25, sz * 1.08)
      cabGroup.add(sleeperWin)

      const mirrorBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 0.22), chromeMat)
      mirrorBox.position.set(0.45, 2.22, sz * 1.32)
      cabGroup.add(mirrorBox)
      for (const ay of [2.42, 2.02]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8).rotateX(Math.PI / 2), chromeMat)
        arm.position.set(0.45, ay, sz * 1.18)
        cabGroup.add(arm)
      }

      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.55, 14), chromeMat)
      stack.position.set(-1.96, 2.25, sz * 0.98)
      cabGroup.add(stack)
      // Perforated chrome heat shield collar
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 14), aluminumMat)
      shield.position.set(-1.96, 1.78, sz * 0.98)
      cabGroup.add(shield)
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 14), chromeMat)
      tip.position.set(-2.03, 3.55, sz * 0.98)
      tip.rotation.z = 0.52
      cabGroup.add(tip)

      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.48, 20).rotateZ(Math.PI / 2), aluminumMat)
      tank.position.set(-0.52, 0.68, sz * 0.96)
      cabGroup.add(tank)
      for (const sx of [-0.95, -0.08]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.018, 8, 20).rotateY(Math.PI / 2), darkSteelMat)
        strap.position.set(sx, 0.68, sz * 0.96)
        cabGroup.add(strap)
      }

      for (const sy of [0.56, 0.78]) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.18), aluminumMat)
        step.position.set(0.42, sy, sz * 1.07)
        cabGroup.add(step)
      }

      const mud = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.58), rubberMat)
      mud.position.set(-3.0, 0.42, sz * 0.96)
      cabGroup.add(mud)
    }

    // Coiled service (blue) & emergency (red) air-brake lines behind cab
    const serviceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.86, 2.0, -0.35),
      new THREE.Vector3(-2.12, 1.62, -0.22),
      new THREE.Vector3(-1.72, 1.48, -0.28),
    ])
    cabGroup.add(new THREE.Mesh(new THREE.TubeGeometry(serviceCurve, 14, 0.024, 6, false), blueLineMat))

    const emergCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.86, 2.0, 0.35),
      new THREE.Vector3(-2.15, 1.58, 0.24),
      new THREE.Vector3(-1.72, 1.48, 0.28),
    ])
    cabGroup.add(new THREE.Mesh(new THREE.TubeGeometry(emergCurve, 14, 0.024, 6, false), redLineMat))

    // Chrome radiator grille + louvers
    const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.84, 1.24), chromeMat)
    grilleFrame.position.set(2.26, 1.32, 0)
    cabGroup.add(grilleFrame)
    const grilleBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 1.12), darkSteelMat)
    grilleBack.position.set(2.29, 1.32, 0)
    cabGroup.add(grilleBack)
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 1.08), chromeMat)
      slat.position.set(2.32, 1.05 + i * 0.11, 0)
      cabGroup.add(slat)
    }

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 2.3), chromeMat)
    bumper.position.set(2.28, 0.64, 0)
    bumper.castShadow = true
    cabGroup.add(bumper)
    for (const sz of [-0.82, 0.82]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.34), headLightMat)
      hl.position.set(2.28, 1.02, sz)
      cabGroup.add(hl)
      const turn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.14), amberLightMat)
      turn.position.set(2.28, 1.02, sz + Math.sign(sz) * 0.24)
      cabGroup.add(turn)
    }
    for (const rz of [-0.55, -0.28, 0, 0.28, 0.55]) {
      const roofDot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.08), amberLightMat)
      roofDot.position.set(0.18, 3.43, rz)
      cabGroup.add(roofDot)
    }

    const fifthWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.12, 20), darkSteelMat)
    fifthWheel.position.set(-2.05, 0.94, 0)
    cabGroup.add(fifthWheel)

    // Tractor axles: always steer + primary drive; 2nd drive toggles dynamically for 4x2 (28 ft) vs 6x4!
    rigRoot.add(createFullAxleAssembly(4.76, true, false, wheelR, rubberMat, chromeMat, darkSteelMat, darkSteelMat, spinWheels))
    rigRoot.add(createFullAxleAssembly(1.78, false, true, wheelR, rubberMat, chromeMat, redHubMat, darkSteelMat, spinWheels))
    const tractorSecondDrive = createFullAxleAssembly(0.68, false, true, wheelR, rubberMat, chromeMat, redHubMat, darkSteelMat, spinWheels)
    rigRoot.add(tractorSecondDrive)

    // === TRAILER ===
    const kingpinX = 1.6
    const trailerPivot = new THREE.Group()
    trailerPivot.position.set(kingpinX, 0, 0)
    sprungGroup.add(trailerPivot)

    const trailerMaterials = [
      trailerWhiteMat,
      trailerRearMat,
      trailerWhiteMat,
      darkSteelMat,
      trailerSideMat,
      trailerSideMat,
    ]
    const trailerBox = new THREE.Mesh(new THREE.BoxGeometry(1, 2.58, 2.34), trailerMaterials)
    trailerBox.position.set(-0.5, 2.38, 0)
    trailerBox.castShadow = true
    trailerBox.receiveShadow = true
    trailerPivot.add(trailerBox)

    // Smooth aerodynamic front corner radius extrusions on trailer nose
    for (const sz of [-1, 1]) {
      const noseCorner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 2.58, 12),
        aluminumMat,
      )
      noseCorner.position.set(-0.02, 2.38, sz * 1.11)
      trailerPivot.add(noseCorner)
    }

    // Small nose-mounted Thermo King refrigeration unit
    const reefer = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 1.28), trailerWhiteMat)
    reefer.position.set(0.18, 2.84, 0)
    reefer.castShadow = true
    trailerPivot.add(reefer)
    const reeferGrille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.88), darkSteelMat)
    reeferGrille.position.set(0.39, 2.88, 0)
    trailerPivot.add(reeferGrille)

    const accentBars: THREE.Mesh[] = []
    for (const sz of [-1, 1]) {
      const topStripe = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 0.03), accentStripeMat)
      topStripe.position.set(-0.5, 3.16, sz * 1.185)
      trailerPivot.add(topStripe)
      accentBars.push(topStripe)

      const loadTrack = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 0.025), aluminumMat)
      loadTrack.position.set(-0.5, 1.56, sz * 1.185)
      trailerPivot.add(loadTrack)
      accentBars.push(loadTrack)
    }

    const loadFills: THREE.Mesh[] = []
    for (const sz of [-1, 1]) {
      const fill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 0.035), loadFillMat)
      fill.position.set(-0.5, 1.56, sz * 1.2)
      trailerPivot.add(fill)
      loadFills.push(fill)
    }

    // Rear doors hardware + ICC guard
    const rearHardware = new THREE.Group()
    trailerPivot.add(rearHardware)
    for (const rz of [-0.62, -0.22, 0.22, 0.62]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.38, 8), chromeMat)
      rod.position.set(-0.04, 2.36, rz)
      rearHardware.add(rod)
    }
    const iccBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 2.22), aluminumMat)
    iccBar.position.set(-0.08, 0.54, 0)
    rearHardware.add(iccBar)
    for (const rz of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.1), darkSteelMat)
      leg.position.set(-0.08, 0.86, rz)
      rearHardware.add(leg)
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12).rotateZ(Math.PI / 2), redLightMat)
      tail.position.set(-0.04, 1.0, rz * 1.25)
      rearHardware.add(tail)
    }

    // Trailer rail & landing gear
    const trailerRail = new THREE.Mesh(new THREE.BoxGeometry(1, 0.18, 1.62), darkSteelMat)
    trailerRail.position.set(-0.5, 1.0, 0)
    trailerPivot.add(trailerRail)
    for (const sz of [-0.88, 0.88]) {
      const legPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.76, 0.14), darkSteelMat)
      legPost.position.set(-1.35, 0.66, sz)
      trailerPivot.add(legPost)
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.24), darkSteelMat)
      foot.position.set(-1.35, 0.28, sz)
      trailerPivot.add(foot)
    }

    const skirtGroup: THREE.Mesh[] = []
    for (const sz of [-1.06, 1.06]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(1, 0.44, 0.04), fenderMat)
      skirt.position.set(-0.5, 0.78, sz)
      skirt.castShadow = true
      trailerPivot.add(skirt)
      skirtGroup.push(skirt)
    }

    // Dynamic Trailer Axles: 1 (Single 28'/40'), 2 (Tandem 48'/53'), 3 (Tridem 60'!)
    const trailerAxles = new THREE.Group()
    rigRoot.add(trailerAxles)
    const trAx1 = createFullAxleAssembly(0, false, false, wheelR, rubberMat, chromeMat, redHubMat, darkSteelMat, spinWheels)
    const trAx2 = createFullAxleAssembly(-1.12, false, false, wheelR, rubberMat, chromeMat, redHubMat, darkSteelMat, spinWheels)
    const trAx3 = createFullAxleAssembly(-2.24, false, false, wheelR, rubberMat, chromeMat, redHubMat, darkSteelMat, spinWheels)
    trailerAxles.add(trAx1, trAx2, trAx3)

    const trailerMudflaps = new THREE.Group()
    for (const side of [-1, 1]) {
      const mud = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.66, 0.62), rubberMat)
      mud.position.set(0, 0.42, side * 0.96)
      trailerMudflaps.add(mud)
    }
    trailerAxles.add(trailerMudflaps)

    // Crosswind lines
    const windMat = new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.42 })
    const windLines: Array<{ line: THREE.Line; speed: number }> = []
    for (let i = 0; i < 12; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 1.45),
      ])
      const line = new THREE.Line(geo, windMat)
      line.position.set(-5.5 + Math.random() * 11, 1.1 + Math.random() * 2.5, -5.5 + Math.random() * 11)
      scene.add(line)
      windLines.push({ line, speed: 0.06 + Math.random() * 0.07 })
    }

    // Drag to orbit
    let isDragging = false
    let prevX = 0
    let orbitAngle = 0.72
    let targetOrbit = 0.72
    const onDown = (e: PointerEvent) => {
      isDragging = true
      prevX = e.clientX
    }
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return
      targetOrbit -= (e.clientX - prevX) * 0.008
      prevX = e.clientX
    }
    const onUp = () => {
      isDragging = false
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)

    const resize = () => {
      const w = Math.max(1, host.clientWidth)
      const h = Math.max(1, host.clientHeight)
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(host)

    let curLenScale = (targetRef.current.lengthFt / 53) * 7.8
    let lenVel = 0
    let curLoadNorm = (targetRef.current.loadLb - 5000) / 43_000
    let loadVel = 0
    let clock = 0
    let rafId = 0

    const animate = () => {
      clock += 0.016
      const { lengthFt, loadLb } = targetRef.current
      const rigCfg = getRigConfiguration(lengthFt)

      // Toggle real-world DOT axle count dynamically!
      tractorSecondDrive.visible = rigCfg.tractorAxles === 2
      trAx2.visible = rigCfg.trailerAxles >= 2
      trAx3.visible = rigCfg.trailerAxles >= 3

      // Reposition rear trailer mudflaps right behind the last active axle
      trailerMudflaps.position.x =
        rigCfg.trailerAxles === 3 ? -2.84 : rigCfg.trailerAxles === 2 ? -1.72 : -0.6

      // Bouncy spring scaling
      const desiredLen = (lengthFt / 53) * 7.8
      lenVel = (lenVel + (desiredLen - curLenScale) * 0.14) * 0.78
      curLenScale += lenVel

      const desiredLoad = Math.max(0.05, Math.min(1, (loadLb - 5000) / 43_000))
      loadVel = (loadVel + (desiredLoad - curLoadNorm) * 0.16) * 0.74
      curLoadNorm += loadVel

      trailerSideTex.repeat.set(Math.max(1, curLenScale / 2.2), 1)
      trailerBox.scale.x = curLenScale
      trailerBox.position.x = -curLenScale / 2
      trailerRail.scale.x = curLenScale * 0.96
      trailerRail.position.x = -curLenScale / 2
      rearHardware.position.x = -curLenScale

      for (let i = 0; i < accentBars.length; i++) {
        const isStripe = i % 2 === 0
        accentBars[i].scale.x = isStripe ? curLenScale * 0.99 : curLenScale * 0.84
        accentBars[i].position.x = -curLenScale / 2
      }
      const trackLen = curLenScale * 0.82
      const fillLen = Math.max(0.22, trackLen * curLoadNorm)
      for (const fill of loadFills) {
        fill.scale.x = fillLen
        fill.position.x = -curLenScale / 2 - (trackLen - fillLen) / 2
      }

      const skirtLen = Math.max(0.35, curLenScale - (rigCfg.trailerAxles === 3 ? 5.1 : 4.0))
      for (const s of skirtGroup) {
        s.scale.x = skirtLen
        s.position.x = -1.72 - skirtLen / 2
        s.visible = curLenScale > 4.4
      }

      const accentHex = getLoadAccentHex(loadLb)
      loadFillMat.color.setHex(accentHex)
      accentStripeMat.color.setHex(accentHex)

      // Anchor trailer rear axle pack accurately to trailer tail
      const rearOffset = rigCfg.trailerAxles === 3 ? 3.04 : rigCfg.trailerAxles === 2 ? 1.92 : 0.82
      trailerAxles.position.x = kingpinX - curLenScale + rearOffset
      rigRoot.position.x = (curLenScale - 7.8) * 0.36

      const squat = curLoadNorm * 0.14
      const bounce = Math.sin(clock * 5.0) * 0.009 + Math.sin(clock * 11) * 0.004
      sprungGroup.position.y = -squat + bounce
      sprungGroup.rotation.x = Math.sin(clock * 1.8) * (0.005 + (lengthFt / 53) * (0.006 + curLoadNorm * 0.01))

      for (const w of spinWheels) w.rotation.z -= 0.072
      for (const d of dashes) {
        d.position.x -= 0.1
        if (d.position.x < -12) d.position.x += 26.4
      }

      const gustMult = 0.8 + (lengthFt / 53) * 0.65 + curLoadNorm * 0.45
      windMat.opacity = loadLb > 40_000 ? 0.62 : loadLb > 30_000 ? 0.45 : 0.28
      windMat.color.setHex(loadLb > 40_000 ? 0xef4444 : loadLb > 30_000 ? 0xf97316 : 0x64748b)
      for (const wl of windLines) {
        wl.line.position.z += wl.speed * gustMult
        if (wl.line.position.z > 5.8) wl.line.position.z = -5.8
      }

      if (!isDragging) targetOrbit += 0.00055
      orbitAngle += (targetOrbit - orbitAngle) * 0.08
      const baseDist = compact ? 16.5 : 15.6
      const dist = Math.max(baseDist, 13.8 + curLenScale * 0.72)
      camera.position.set(
        Math.sin(orbitAngle) * dist,
        4.1 + Math.sin(clock * 0.55) * 0.1,
        Math.cos(orbitAngle) * dist,
      )
      camera.lookAt(0, 1.48, 0)

      renderer.render(scene, camera)
      rafId = requestAnimationFrame(animate)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      envTex.dispose()
      pmrem.dispose()
      trailerSideTex.dispose()
      trailerRearTex.dispose()
      renderer.dispose()
      host.removeChild(renderer.domElement)
    }
  }, [webglError, compact, frameless])

  const riskTier =
    loadWeightLb > 40_000
      ? RISK_COLORS.severe
      : loadWeightLb > 30_000
        ? RISK_COLORS.high
        : RISK_COLORS.low

  if (webglError) {
    return (
      <div
        style={{
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 12,
          color: 'var(--ink-secondary)',
          padding: 12,
        }}
      >
        {config.label} · {config.axleCode} · {truckLengthFt} ft · {loadWeightLb.toLocaleString()} lb
      </div>
    )
  }

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        cursor: 'grab',
      }}
    >
      <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />

      {frameless ? (
        <div
          style={{
            position: 'absolute',
            bottom: 8,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          <span
            className="font-data"
            style={{
              background: 'rgba(255,255,255,0.92)',
              border: '1px solid #cbd5e1',
              borderRadius: 3,
              padding: '2px 8px',
              fontSize: 10.5,
              fontWeight: 600,
              color: '#0f172a',
              boxShadow: '0 2px 6px rgba(15,23,42,0.1)',
            }}
          >
            {config.label} · {config.axleCode} · {config.totalTires} tires
          </span>
          <span
            className="font-data"
            style={{
              background: riskTier.tintBg,
              color: riskTier.text,
              border: `1px solid ${riskTier.border}`,
              borderRadius: 3,
              padding: '2px 7px',
              fontSize: 10.5,
              fontWeight: 600,
              boxShadow: '0 2px 6px rgba(15,23,42,0.08)',
            }}
          >
            {truckLengthFt} ft · {Math.round(loadWeightLb / 1000)}k lb
          </span>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            top: 8,
            left: 10,
            right: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
            pointerEvents: 'none',
          }}
        >
          <span
            className="font-data"
            style={{
              background: 'rgba(255,255,255,0.92)',
              border: '1px solid #cbd5e1',
              borderRadius: 3,
              padding: '2px 7px',
              fontSize: 10.5,
              fontWeight: 600,
              color: '#0f172a',
            }}
          >
            {config.label} · {config.axleCode}
          </span>
          <span
            className="font-data"
            style={{
              background: riskTier.tintBg,
              color: riskTier.text,
              border: `1px solid ${riskTier.border}`,
              borderRadius: 3,
              padding: '2px 7px',
              fontSize: 10.5,
              fontWeight: 600,
            }}
          >
            {config.totalTires} tires · {truckLengthFt} ft
          </span>
        </div>
      )}
    </div>
  )
}
