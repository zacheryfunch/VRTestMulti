import * as THREE from 'three'
import { joinRoom, selfId } from 'trystero'
import QRCode from 'qrcode'

// ---------- settings ----------
const APP_ID = 'zacheryfunch-vr-hello-v1'
const COLORS = ['#ff5a5f', '#ffb400', '#3ecf6e', '#2fa8ff', '#a66bff', '#ff7ac6']
const SLOTS = 6            // spots around the room where people appear
const RING = 1.3           // how far from the middle (metres)
const SEND_EVERY = 50      // ms between position updates (20 a second)
const MOVE_SPEED = 1.6     // metres a second with the thumbstick
const TOUCH_DIST = 0.11    // hands this close = high five

const $ = id => document.getElementById(id)
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, v) } catch {} }
}

// ---------- menu ----------
let myName = store.get('vrh-name', '')
let myColor = Math.min(COLORS.length - 1, Math.max(0, +store.get('vrh-color', Math.floor(Math.random() * COLORS.length)) || 0))
const urlCode = new URLSearchParams(location.search).get('room')
$('name').value = myName
$('code').value = (urlCode || store.get('vrh-code', 'HOME')).toUpperCase()

COLORS.forEach((c, i) => {
  const b = document.createElement('button')
  b.style.background = c
  b.setAttribute('aria-label', 'colour ' + (i + 1))
  b.onclick = () => { myColor = i; paintColors(); sendProfile() ; refreshMyHands() }
  $('colors').appendChild(b)
})
function paintColors() {
  [...$('colors').children].forEach((b, i) => b.classList.toggle('on', i === myColor))
}
paintColors()

function readMenu() {
  myName = ($('name').value.trim() || 'Player').slice(0, 12)
  const code = ($('code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'HOME').slice(0, 6)
  $('code').value = code
  store.set('vrh-name', $('name').value.trim())
  store.set('vrh-color', String(myColor))
  store.set('vrh-code', code)
  return code
}

// ---------- 3D scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
renderer.setSize(innerWidth, innerHeight)
renderer.xr.enabled = true
renderer.xr.setReferenceSpaceType('local-floor')
try { renderer.xr.setFoveation(1) } catch {}
document.body.prepend(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color('#9fd8ff')
scene.fog = new THREE.Fog('#9fd8ff', 12, 30)

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 60)
camera.position.set(0, 1.6, 0)
const rig = new THREE.Group()       // "you": moving this moves you around the room
rig.add(camera)
scene.add(rig)

scene.add(new THREE.HemisphereLight('#ffffff', '#7a6a55', 2.2))
const sun = new THREE.DirectionalLight('#ffffff', 1.4)
sun.position.set(3, 6, 2)
scene.add(sun)

buildRoom()

function buildRoom() {
  // checkered grass-and-sand floor drawn on a little canvas
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const g = cv.getContext('2d')
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = (x + y) % 2 ? '#7ccf6a' : '#8ad877'
    g.fillRect(x * 8, y * 8, 8, 8)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.magFilter = THREE.NearestFilter
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(5, 5)
  tex.colorSpace = THREE.SRGBColorSpace
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshLambertMaterial({ map: tex }))
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)

  // round rug in the middle
  const rug = new THREE.Mesh(new THREE.CircleGeometry(0.6, 40), new THREE.MeshLambertMaterial({ color: '#ffe08a' }))
  rug.rotation.x = -Math.PI / 2
  rug.position.y = 0.005
  scene.add(rug)

  // a coloured spot for each place someone can appear
  for (let i = 0; i < SLOTS; i++) {
    const p = slotPos(i)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 32),
      new THREE.MeshLambertMaterial({ color: COLORS[i % COLORS.length] }))
    ring.rotation.x = -Math.PI / 2
    ring.position.set(p.x, 0.006, p.z)
    scene.add(ring)
  }

  // trees and blocks around the edge so you can tell which way you're facing
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#8a5a33' })
  const leafMat = new THREE.MeshLambertMaterial({ color: '#2f9e4f' })
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.2, 8)
  const leafGeo = new THREE.ConeGeometry(0.8, 1.8, 8)
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.3
    const r = 6 + (i % 3)
    const t = new THREE.Mesh(trunkGeo, trunkMat)
    t.position.set(Math.sin(a) * r, 0.6, Math.cos(a) * r)
    const l = new THREE.Mesh(leafGeo, leafMat)
    l.position.set(t.position.x, 2, t.position.z)
    scene.add(t, l)
  }
  const boxGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5)
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2
    const b = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: COLORS[i] }))
    b.position.set(Math.sin(a) * 3.4, 0.25, Math.cos(a) * 3.4)
    b.rotation.y = a
    scene.add(b)
  }
}

function slotPos(i) {
  const a = i / SLOTS * Math.PI * 2
  return { x: Math.sin(a) * RING, z: Math.cos(a) * RING, a }
}

// ---------- little text signs ----------
function makeSign(w, h, scale) {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(scale * w / h, scale),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
  mesh.userData.draw = (lines, bg = 'rgba(30,35,80,0.85)') => {
    const g = cv.getContext('2d')
    g.clearRect(0, 0, w, h)
    g.fillStyle = bg
    const r = h * 0.25
    g.beginPath()
    if (g.roundRect) g.roundRect(0, 0, w, h, r); else g.rect(0, 0, w, h)
    g.fill()
    g.fillStyle = '#fff'
    g.textAlign = 'center'; g.textBaseline = 'middle'
    const size = Math.floor(h / (lines.length + 0.6))
    g.font = `bold ${size}px system-ui, sans-serif`
    lines.forEach((t, i) => g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.05, w - 20))
    tex.needsUpdate = true
  }
  return mesh
}

const statusSign = makeSign(512, 160, 0.3)
statusSign.position.set(0, 2.5, 0)
scene.add(statusSign)

// ---------- avatars ----------
function makeHand(color) {
  const hand = new THREE.Group()
  const mat = new THREE.MeshLambertMaterial({ color })
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), mat)
  palm.scale.set(1, 0.7, 1.25)
  const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), mat)
  thumb.position.set(0.038, 0, -0.02)
  hand.add(palm, thumb)
  hand.userData.mat = mat
  return hand
}

function makeAvatar(colorIdx, name) {
  const color = COLORS[colorIdx] || COLORS[0]
  const root = new THREE.Group()
  const bodyMat = new THREE.MeshLambertMaterial({ color })

  // head with a friendly face (face points along -z, like the camera)
  const head = new THREE.Group()
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 18), bodyMat))
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const black = new THREE.MeshBasicMaterial({ color: '#111111' })
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), white)
    eye.position.set(side * 0.05, 0.03, -0.12)
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), black)
    pupil.position.set(side * 0.05, 0.03, -0.152)
    head.add(eye, pupil)
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 16, Math.PI), black)
  smile.position.set(0, -0.035, -0.128)
  smile.rotation.z = Math.PI
  head.add(smile)

  // body hangs under the head and only turns left/right
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.55, 14), bodyMat)

  const tag = makeSign(256, 64, 0.11)
  tag.userData.draw([name || 'Player'], color)

  const left = makeHand(color), right = makeHand(color)
  left.visible = right.visible = false
  root.add(head, body, tag, left, right)
  scene.add(root)
  return {
    root, head, body, tag, left, right, bodyMat, colorIdx, name,
    target: { h: null, l: null, r: null },
    lastSeen: performance.now()
  }
}

function setAvatarLook(av, colorIdx, name) {
  if (av.colorIdx === colorIdx && av.name === name) return
  av.colorIdx = colorIdx; av.name = name
  const color = COLORS[colorIdx] || COLORS[0]
  av.bodyMat.color.set(color)
  av.left.userData.mat.color.set(color)
  av.right.userData.mat.color.set(color)
  av.tag.userData.draw([name || 'Player'], color)
}

// ---------- my own hands (from the controllers) ----------
const myHands = []   // { grip, hand, gamepad, handedness, cooldown }
for (let i = 0; i < 2; i++) {
  const grip = renderer.xr.getControllerGrip(i)
  const hand = makeHand(COLORS[myColor])
  hand.visible = false
  grip.add(hand)
  rig.add(grip)
  const h = { grip, hand, gamepad: null, handedness: '', source: null, cooldown: 0 }
  grip.addEventListener('connected', e => {
    h.source = e.data; h.gamepad = e.data.gamepad; h.handedness = e.data.handedness
    hand.visible = true
  })
  grip.addEventListener('disconnected', () => {
    h.source = null; h.gamepad = null; hand.visible = false
  })
  myHands.push(h)
}
function refreshMyHands() {
  myHands.forEach(h => h.hand.userData.mat.color.set(COLORS[myColor]))
}

// ---------- sparkles for high fives ----------
const sparkles = []
const sparkGeo = new THREE.OctahedronGeometry(0.02)
function sparkle(pos) {
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: COLORS[i % COLORS.length], transparent: true }))
    m.position.copy(pos)
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(0.8 + Math.random())
    scene.add(m)
    sparkles.push({ m, v, life: 0.7 })
  }
}
function updateSparkles(dt) {
  for (let i = sparkles.length - 1; i >= 0; i--) {
    const s = sparkles[i]
    s.life -= dt
    s.m.position.addScaledVector(s.v, dt)
    s.v.y -= 1.5 * dt
    s.m.rotation.x += dt * 8
    s.m.material.opacity = Math.max(0, s.life / 0.7)
    if (s.life <= 0) {
      scene.remove(s.m); s.m.material.dispose()
      sparkles.splice(i, 1)
    }
  }
}

// ---------- online room ----------
let room = null, act = {}
let roomCode = ''
let mySlot = 0
const others = {}   // peerId -> { profile, av }

function onlineProblem() {
  if (!window.isSecureContext || !(window.crypto && crypto.subtle))
    return 'This page needs a secure (https) web address to go online.'
  if (!window.RTCPeerConnection || !window.WebSocket)
    return 'This browser can’t make online connections.'
  return ''
}

function connect(code) {
  if (room && roomCode === code) return
  leaveRoom()
  roomCode = code
  const problem = onlineProblem()
  if (problem) { setStatus(['😕 Can’t go online here', problem]); return }
  try {
    room = joinRoom({ appId: APP_ID }, 'vr-' + code, {
      onJoinError: () => setStatus(['Having trouble connecting…', 'Try Wi-Fi on every headset'])
    })
  } catch (e) {
    setStatus(['😕 Couldn’t go online', String(e && e.message || e)]); room = null; return
  }
  act.profile = room.makeAction('profile')
  act.pose = room.makeAction('pose')

  room.onPeerJoin = peerId => {
    act.profile.send(myProfile(), { target: peerId })
  }
  room.onPeerLeave = peerId => removeOther(peerId)

  act.profile.onMessage = (p, { peerId }) => {
    if (!p || typeof p !== 'object') return
    const o = others[peerId] || (others[peerId] = { profile: {}, av: null })
    o.profile = { n: String(p.n || 'Player').slice(0, 12), c: (p.c | 0) % COLORS.length, s: p.s | 0 }
    if (!o.av) o.av = makeAvatar(o.profile.c, o.profile.n)
    else setAvatarLook(o.av, o.profile.c, o.profile.n)
    fixMySlot()
    updateStatus()
  }
  act.pose.onMessage = (d, { peerId }) => {
    const o = others[peerId]
    if (!o || !o.av || !d || !Array.isArray(d.h)) return
    o.av.target.h = d.h; o.av.target.l = d.l || null; o.av.target.r = d.r || null
    o.av.lastSeen = performance.now()
  }

  mySlot = 0
  placeMeAtSlot()
  sendProfile()
  updateStatus()
}

function leaveRoom() {
  try { room && room.leave() } catch {}
  room = null
  for (const id of Object.keys(others)) removeOther(id)
}

function removeOther(peerId) {
  const o = others[peerId]
  if (!o) return
  if (o.av) scene.remove(o.av.root)
  delete others[peerId]
  updateStatus()
}

function myProfile() { return { n: myName, c: myColor, s: mySlot } }
function sendProfile() { if (room && act.profile) act.profile.send(myProfile()).catch(() => {}) }

// If someone already stands on my spot, the one with the "bigger" id moves to a free spot.
function fixMySlot() {
  const taken = new Set()
  let clash = false
  for (const [id, o] of Object.entries(others)) {
    if (o.profile.s === undefined) continue
    taken.add(o.profile.s)
    if (o.profile.s === mySlot && id < selfId) clash = true
  }
  if (!clash) return
  for (let i = 0; i < SLOTS; i++) {
    if (!taken.has(i)) { mySlot = i; break }
  }
  placeMeAtSlot()
  sendProfile()
}

function placeMeAtSlot() {
  const p = slotPos(mySlot)
  rig.position.set(p.x, 0, p.z)
  rig.rotation.set(0, p.a, 0)     // face the middle of the room
}

function setStatus(lines) {
  statusSign.userData.draw(lines)
  $('hudText').textContent = lines.join(' · ')
}
function updateStatus() {
  if (!room) return setStatus(['VR Hello'])
  const names = Object.values(others).map(o => o.profile.n).filter(Boolean)
  if (!names.length) setStatus(['Room ' + roomCode, 'Waiting for someone…'])
  else setStatus(['Room ' + roomCode + ' · ' + (names.length + 1) + ' here 🎉', [myName, ...names].join(', ')])
}
setStatus(['VR Hello'])

// ---------- sending my position ----------
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion()
const r3 = n => Math.round(n * 1000) / 1000
function poseOf(obj) {
  obj.getWorldPosition(tmpV); obj.getWorldQuaternion(tmpQ)
  return [r3(tmpV.x), r3(tmpV.y), r3(tmpV.z), r3(tmpQ.x), r3(tmpQ.y), r3(tmpQ.z), r3(tmpQ.w)]
}
let lastSend = 0
function sendPose(now) {
  if (!room || !act.pose || now - lastSend < SEND_EVERY) return
  if (!Object.keys(others).length) return
  lastSend = now
  const msg = { h: poseOf(camera) }
  for (const h of myHands) {
    if (!h.source || !h.hand.visible) continue
    if (h.handedness === 'left') msg.l = poseOf(h.grip)
    else msg.r = poseOf(h.grip)
  }
  act.pose.send(msg).catch(() => {})
}

// ---------- moving other people smoothly ----------
const yAxis = new THREE.Vector3(0, 1, 0)
const euler = new THREE.Euler(0, 0, 0, 'YXZ')
function lerpTo(obj, t, k) {
  if (!t) return false
  tmpV.set(t[0], t[1], t[2])
  tmpQ.set(t[3], t[4], t[5], t[6]).normalize()
  obj.position.lerp(tmpV, k)
  obj.quaternion.slerp(tmpQ, k)
  return true
}
function updateOthers(dt, now) {
  const k = 1 - Math.pow(0.0005, dt)   // smooth but quick
  for (const o of Object.values(others)) {
    const av = o.av
    if (!av) continue
    const fresh = now - av.lastSeen < 5000
    av.root.visible = !!av.target.h && fresh
    if (!av.root.visible) continue
    lerpTo(av.head, av.target.h, k)
    // body sits under the head, turning only left/right
    euler.setFromQuaternion(av.head.quaternion)
    av.body.position.set(av.head.position.x, av.head.position.y - 0.45, av.head.position.z)
    av.body.quaternion.setFromAxisAngle(yAxis, euler.y)
    av.tag.position.set(av.head.position.x, av.head.position.y + 0.26, av.head.position.z)
    av.tag.lookAt(camera.getWorldPosition(tmpV))
    av.left.visible = lerpTo(av.left, av.target.l, k)
    av.right.visible = lerpTo(av.right, av.target.r, k)
  }
}

// ---------- high fives: buzz when my hand touches someone's hand ----------
const myHandPos = new THREE.Vector3(), otherHandPos = new THREE.Vector3()
function checkHighFives(dt) {
  for (const h of myHands) {
    h.cooldown = Math.max(0, h.cooldown - dt)
    if (!h.source || !h.hand.visible || h.cooldown > 0) continue
    h.grip.getWorldPosition(myHandPos)
    for (const o of Object.values(others)) {
      const av = o.av
      if (!av || !av.root.visible) continue
      for (const oh of [av.left, av.right]) {
        if (!oh.visible) continue
        if (myHandPos.distanceTo(oh.getWorldPosition(otherHandPos)) < TOUCH_DIST) {
          h.cooldown = 0.6
          sparkle(myHandPos.clone().lerp(otherHandPos, 0.5))
          buzz(h, 0.7, 120)
        }
      }
    }
  }
}
function buzz(h, strength, ms) {
  try {
    const act = h.gamepad && h.gamepad.hapticActuators && h.gamepad.hapticActuators[0]
    if (act && act.pulse) act.pulse(strength, ms)
  } catch {}
}

// ---------- walking with the thumbsticks ----------
let snapReady = true
const fwd = new THREE.Vector3(), side = new THREE.Vector3(), headW = new THREE.Vector3()
function thumbsticks(dt) {
  for (const h of myHands) {
    const gp = h.gamepad
    if (!gp || !gp.axes || gp.axes.length < 4) continue
    const x = gp.axes[2], y = gp.axes[3]
    if (h.handedness === 'left') {
      if (Math.abs(x) < 0.15 && Math.abs(y) < 0.15) continue
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize()
      side.crossVectors(fwd, yAxis)
      rig.position.addScaledVector(fwd, -y * MOVE_SPEED * dt)
      rig.position.addScaledVector(side, x * MOVE_SPEED * dt)
    } else {
      if (Math.abs(x) < 0.3) { snapReady = true; continue }
      if (!snapReady || Math.abs(x) < 0.7) continue
      snapReady = false
      // turn 30° around where my head is, not around the rig's corner
      camera.getWorldPosition(headW)
      const turn = x > 0 ? -Math.PI / 6 : Math.PI / 6
      rig.position.sub(headW).applyAxisAngle(yAxis, turn).add(headW)
      rig.rotation.y += turn
    }
  }
}

// ---------- looking around without a headset (mouse / finger drag, WASD) ----------
let yaw = 0, pitch = 0, dragging = false, lastX = 0, lastY = 0
const keys = {}
renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY })
addEventListener('pointerup', () => dragging = false)
addEventListener('pointermove', e => {
  if (!dragging || renderer.xr.isPresenting) return
  yaw += (e.clientX - lastX) * 0.005
  pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - lastY) * 0.005))
  lastX = e.clientX; lastY = e.clientY
})
addEventListener('keydown', e => keys[e.key.toLowerCase()] = true)
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false)
function flatControls(dt) {
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0)
  const s = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0)
  if (!f && !s) return
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize()
  side.crossVectors(fwd, yAxis)
  rig.position.addScaledVector(fwd, f * MOVE_SPEED * dt)
  rig.position.addScaledVector(side, s * MOVE_SPEED * dt)
}

// ---------- main loop ----------
let lastT = performance.now()
renderer.setAnimationLoop(() => {
  const now = performance.now()
  const dt = Math.min(0.1, (now - lastT) / 1000)
  lastT = now
  if (renderer.xr.isPresenting) { thumbsticks(dt); checkHighFives(dt) }
  else flatControls(dt)
  updateOthers(dt, now)
  updateSparkles(dt)
  statusSign.lookAt(camera.getWorldPosition(tmpV))
  renderer.render(scene, camera)
  sendPose(now)
})

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

// ---------- buttons ----------
const note = t => $('note').textContent = t
let vrOK = false
if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-vr').then(ok => {
    vrOK = ok
    if (!ok) note('No VR headset found here. Open this page in the Quest browser, or just look around.')
  }).catch(() => note('No VR headset found here.'))
} else {
  note('This browser can’t do VR. Open this page in the Quest browser, or just look around.')
}

$('vrBtn').onclick = async () => {
  const code = readMenu()
  if (!vrOK) { note('No VR headset here. Try the Quest browser!'); return }
  let session
  try {
    session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] })
  } catch (e) {
    note('Couldn’t start VR: ' + (e && e.message || e)); return
  }
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0)
  await renderer.xr.setSession(session)
  $('menu').hidden = true
  connect(code)
  session.addEventListener('end', () => {
    camera.position.set(0, 1.6, 0); yaw = pitch = 0
    $('menu').hidden = false
  })
}

$('lookBtn').onclick = () => {
  const code = readMenu()
  camera.position.set(0, 1.6, 0); yaw = pitch = 0
  $('menu').hidden = true
  $('hud').hidden = false
  connect(code)
}
$('menuBtn').onclick = () => { $('hud').hidden = true; $('menu').hidden = false }
// ---------- "open it on a Quest": QR for a phone + Meta's send-to-headset link ----------
const onQuest = /OculusBrowser|Quest/i.test(navigator.userAgent)
function cleanCode() {
  return ($('code').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'HOME').slice(0, 6)
}
function updateShare() {
  if (onQuest) return              // already on a headset: no need to send it there
  const code = cleanCode()
  const playUrl = location.origin + location.pathname + '?room=' + code
  const launch = 'https://www.oculus.com/open_url/?url=' + encodeURIComponent(playUrl)
  $('shareCode').textContent = code
  $('sendBtn').href = launch
  QRCode.toCanvas($('qr'), launch, { width: 220, margin: 0 }).catch(() => { $('qr').hidden = true })
  $('share').hidden = false
}
updateShare()
$('code').addEventListener('input', updateShare)

$('name').addEventListener('change', () => { readMenu(); sendProfile(); updateStatus() })
