'use strict'
const { createCanvas, Path2D, GlobalFonts } = require('@napi-rs/canvas')
const W = 1280,
  H = 720,
  FPS = 24,
  FRAMES = 444,
  cv = createCanvas(W, H)
let c = cv.getContext('2d')
const fonts = {
  bold: 'barlow-condensed/800ExtraBold/BarlowCondensed_800ExtraBold.ttf',
  fun: 'lilita-one/400Regular/LilitaOne_400Regular.ttf',
}
for (const [alias, file] of Object.entries(fonts)) {
  if (!GlobalFonts.registerFromPath(require.resolve('@expo-google-fonts/' + file), 'f' + alias)) {
    throw new Error('Font registration failed: ' + file)
  }
}
const manager = require('./manager.cjs')
const salesFace = require('./sales-face.cjs')
const mouths = require('./mouths.json')
const spk = Array(FRAMES).fill('')
if (mouths.length !== FRAMES) throw new Error('mouths.json needs one value per frame')
let previous = 0
for (const [a, b, role] of require('./times.json')) {
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a < previous ||
    b <= a ||
    b > FRAMES ||
    !['S', 'M'].includes(role)
  ) {
    throw new Error('Invalid speech interval at frame ' + a)
  }
  spk.fill(role, a, b)
  previous = b
}
const B = '#201b25',
  ink = '#1d2e43',
  navy = '#203557',
  te = '#0a796b',
  gr = '#168368',
  red = '#cb3024',
  yellow = '#ffdf55',
  paper = '#fffae9',
  wht = '#fffdf8',
  brown = '#814738',
  shade = '#301d212b',
  pi = Math.PI
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, f) => a + (b - a) * f,
  smooth = (x) => x * x * (3 - 2 * x),
  ease = (a, d, t) => smooth(clamp((t - a) / d)),
  k = (a, d, t) => clamp((t - a) / d),
  pop = (a, d, t, z = 1.32) => {
    let p = k(a, d, t) - 1
    return 1 + (1 + z) * p * p * p + z * p * p
  },
  arc = (a, d, t) => Math.sin(pi * k(a, d, t)),
  out = (a, d, t) => 1 - (1 - k(a, d, t)) ** 3
function group(x, y, r, s, f, sy = s) {
  if (Math.abs(s) < 0.001 || Math.abs(sy) < 0.001) return
  c.save()
  c.translate(x, y)
  c.rotate(r)
  c.scale(s, sy)
  f()
  c.restore()
}
function finish(fill, col, lw, p) {
  if (fill) {
    c.fillStyle = fill
    p ? c.fill(p) : c.fill()
  }
  if (col && lw) {
    c.lineWidth = lw
    c.strokeStyle = col
    p ? c.stroke(p) : c.stroke()
  }
}
function box(x, y, w, h, f, b = null, l = 4, r = 0) {
  c.beginPath()
  if (r) c.roundRect(x, y, w, h, r)
  else c.rect(x, y, w, h)
  finish(f, b, l)
}
function oval(x, y, rx, ry, f, b = null, l = 4) {
  if (rx <= 0 || ry <= 0) return
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, 0, 2 * pi)
  finish(f, b, l)
}
function path2(d, f, b = B, l = 4) {
  finish(f, b, l, new Path2D(d))
}
function line(d, b = B, l = 4) {
  path2(d, null, b, l)
}
function txt(
  t,
  x,
  y,
  size,
  font = 'bold',
  col = ink,
  align = 'center',
  max = 2000,
  stroke = null,
  sw = 6,
) {
  c.font = size + 'px f' + font
  c.textAlign = align
  c.textBaseline = 'middle'
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = sw
    c.strokeText(t, x, y, max)
  }
  c.fillStyle = col
  c.fillText(t, x, y, max)
}
function clip(x, y, W, H, fn) {
  c.save()
  c.beginPath()
  c.rect(x, y, W, H)
  c.clip()
  fn()
  c.restore()
}
function rays(x, y, r1, r2, start = 0, n = 3, step = 0.3, b = B, w = 5) {
  for (let i = 0; i < n; i++) {
    let a = start + step * i
    line(
      'M' +
        (x + r1 * Math.cos(a)) +
        ' ' +
        (y + r1 * Math.sin(a)) +
        ' L' +
        (x + (r2 - (i % 2) * 9) * Math.cos(a)) +
        ' ' +
        (y + (r2 - (i % 2) * 9) * Math.sin(a)),
      b,
      w,
    )
  }
}
function tape(x, y, w, r) {
  group(x, y, r, 1, () => {
    box(-w / 2, -15, w, 30, '#f4d18dcc', '#a4874a80', 1, 2)
    line('M-' + (w / 2 - 5) + ' -8 H' + (w / 2 - 5), '#ffefbeaa', 2)
  })
}
function rand(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
let cache = {}
function bg(id, build) {
  if (!cache[id]) {
    let prev = c,
      b = createCanvas(W, H)
    c = b.getContext('2d')
    c.lineJoin = c.lineCap = 'round'
    build()
    cache[id] = b
    c = prev
  }
  c.drawImage(cache[id], 0, 0)
}
function wood(y = 0, tone = false) {
  const rng = rand(235)
  for (let i = 0; i < 9; i++) {
    let h = 112,
      Y = y + i * h
    if (Y > 720) break
    box(
      -10,
      Y,
      1300,
      h,
      tone ? ['#d98c55', '#e59e64', '#edaa70'][i % 3] : ['#e6a465', '#eeb77c', '#e8a66b'][i % 3],
      '#995839',
      3,
    )
    for (let j = 0; j < 20; j++) {
      const x = rng() * 1380 - 80,
        z = Y + 9 + rng() * 92
      line('M' + x + ' ' + z + 'q45 -5 91 -1t' + Math.round(120 * rng() + 12) + ' -1', '#74331923', 2.5)
    }
    line('M0 ' + (Y + 4) + 'H1280', '#ffe2a857', 3)
  }
}
function windowFrame(x, y, w, h) {
  box(x + 9, y + 14, w, h, '#52777a45')
  box(x, y, w, h, '#b97f54', '#4a3b36', 4, 3)
  box(x + 13, y + 15, w - 26, h - 31, '#bfe7ef', '#5e5752', 3)
  clip(x + 14, y + 16, w - 28, h - 32, () => {
    oval(x + 117, y + 110, 79, 22, '#fffef1')
    oval(x + 93, y + 98, 25, 23, '#fffef1')
    oval(x + 127, y + 95, 28, 32, '#fffef1')
    for (let i = 0; i < 6; i++) {
      let u = x + i * 85,
        v = y + h - 78 - ((i * 133) % 91)
      box(u, v, 93, 170, ['#98c7cb', '#91bbba', '#9fc8c2'][i % 3], '#659a9c', 2)
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++) box(u + 11 + 24 * j, v + 11 + 28 * k, 12, 15, '#749fa4')
    }
    for (let i = 0; i < 3; i++) box(x + i * 78, y + 243, 2, 51, '#f4d89a')
  })
  box(x + w / 2 - 6, y + 14, 12, h - 28, '#f6dfb6', '#785a45', 3)
  box(x + 12, y + h * 0.53, w - 24, 13, '#f6dfb6', '#785a45', 3)
  box(x - 14, y + h - 12, w + 28, 23, '#f3cd98', '#61443b', 4, 3)
  for (let i = 0; i < 4; i++) box(x - 3, y - 3 + i * 15, w + 6, 14, '#e6c69c', '#7e604f', 2.5, 3)
  line('M' + (x + w - 31) + ' ' + y + 'v144', '#815d3b', 3)
  oval(x + w - 31, y + 144, 6, 8, '#b37c47', '#694736', 2)
}
function confetti(t, ts, x, y, n = 54) {
  let r = rand(11)
  for (let i = 0; i < n; i++) {
    let el = t - ts - 0.3 * r(),
      l = r() * 2 - 1,
      v = r() * 510 + 386,
      m = r() * 8,
      col = ['#e1402d', '#e49a19', '#feda47', '#38799c', '#128d7d'][i % 5]
    if (el > 0 && el < 2.56)
      group(
        x + l * el * 458 + 7 * Math.sin(el * 7 + i),
        y - v * el + 365 * el * el,
        el * m,
        1,
        () => box(-7, -3, 14, 6, col, B, 1.4, 1),
        0.45 + 0.55 * Math.cos(el * m),
      )
  }
}
const sin = Math.sin,
  cos = Math.cos
const K = '#100e12',
  pulse = (a, d, t) => arc(a, d, t) ** 2
function linear(x, y, x2, y2, ...cols) {
  let a = c.createLinearGradient(x, y, x2, y2)
  cols.forEach((v, i) => a.addColorStop(i / (cols.length - 1), v))
  return a
}
function sales(x, y, s, t, o = {}) {
  const phase = t * 3.21 + 2.4
  const bend = o.lean || 0,
    lift = (o.lift || 0) + (o.breathe ?? 1) * 2.25 * sin(phase),
    tilt = (o.tilt || 0) + (o.breathe ?? 1) * 0.012 * sin(phase + 0.7),
    sl = o.step || 0,
    side = o.flip ? -1 : 1

  let blink = o.blink || 0
  const arm = (j, u, v, dx = null, dy = null, cap = 0) => {
    let x0 = x + s * (bend + j * 58),
      y0 = y + s * (28 + lift)
    let mx = dx == null ? (x0 + u) / 2 + j * Math.max(20, 44 * s - 0.12 * Math.abs(x0 - u)) : dx
    let my = dy == null ? (y0 + v) / 2 + Math.min(65, 25 * s + 0.15 * Math.abs(x0 - u)) : dy
    c.beginPath()
    c.moveTo(x0, y0)
    c.quadraticCurveTo(mx, my, u, v)
    if (cap) c.quadraticCurveTo(u + cap * 0.3, v - 5, u + cap, v - 4)
    finish(null, K, 6.4 * s)
  }
  group(x, y, 0, s, () => {
    if (!o.seat) {
      oval(0, 208, 89 + Math.abs(sl) * 11, 13, '#1a192226')
      for (let i of [-1, 1]) {
        let fx = i * (30 + sl * 24) + 5 * sl,
          fy = 208 - Math.max(0, i * sl) * 23
        line(
          'M' +
            30 * i +
            ' ' +
            (130 + lift) +
            ' Q' +
            (28 * i + 13 * sl - 2 * Math.abs(lift)) +
            ' ' +
            (174 - 7 * Math.abs(sl)) +
            ' ' +
            fx +
            ' ' +
            fy +
            ' l' +
            i * 16 +
            ' ' +
            -Math.max(0, i * sl) * 5,
          K,
          6.5,
        )
      }
    }
    for (let i of [-1, 1])
      if (i == -1 ? o.left === undefined : o.right === undefined)
        line(
          'M' +
            (bend + i * 56) +
            ' ' +
            (23 + lift) +
            'Q' +
            (i * 128 + bend) +
            ' ' +
            (73 + lift) +
            ' ' +
            (i * 58 + bend * 0.1) +
            ' ' +
            (110 + lift),
          K,
          6.5,
        )
    // jacket, shirt and collar
    c.save()
    c.translate(0, lift)
    c.transform(1, 0, -bend / 144, 1, bend, 0)
    const style = ['#007f83', '#004956', '#e5280a']
    const suit = linear(-63, 6, 65, 139, style[0], style[1])
    path2(
      'M-66 142Q-67 103 -67 59Q-66 -11 -33 -30Q-14 -44 27 -35Q65 -21 66 53L66 142Q-2 150 -66 142Z',
      suit,
      K,
      5,
    )
    path2('M-49 -24L0 74L47 -24Z', '#fff9ed', K, 4)
    path2('M-6 11L-15 58L0 72L15 58L6 11Z', style[2], K, 3.5)
    path2('M-14 7L0 -4L13 7L6 22L-6 22Z', style[2], K, 3.4)
    path2('M-46 -22L-20 27L-1 0L19 26L42 -20Z', '#fff9f0', K, 3.4)
    line('M-38 1L-20 39', '#c3b5ac', 3)
    line('M0 73V144', K, 3.5)
    path2('M22 45L32 25L39 35L45 29L51 46Z', wht, K, 3)
    c.restore()
    group(
      bend + -side,
      lift + 1 + (o.nod || 0),
      tilt,
      side,
      () => {
        let v = {
          t,
          open: o.open,
          asym: o.asym,
          lip: o.lip,
          mood: o.mood || 'smile',
          blink,
          lookX: side * (o.gaze ?? -0.65),
          lookY: o.down || 0,
          talk: o.talk ? mouths[Math.floor(t * 24 + 0.001)] || 0 : 0,
          brow: o.brow || 0,
        }
        salesFace(c, v)
      },
      1,
    )
  })
  if (o.left) arm(-1, ...o.left)
  if (o.right) arm(1, ...o.right)
  return { x, y, s, arm, L: (...p) => arm(-1, ...p), R: (...p) => arm(1, ...p) }
}
function table(y = 495, h = 125) {
  wood(y)
  line('M0 ' + y + 'H1280', B, 5)
  box(0, y + h, 1280, 121, '#995238', '#55281f', 5)
  box(0, y + h + 7, 1280, 6, '#bc6d43')
  box(0, y + h + 27, 1280, 78, '#ac6041', '#743422', 4)
}
function plant(x, y, s, r = 0) {
  group(x, y, r, s, () => {
    for (let i = -2; i < 3; i++)
      group(0, -47, 0.46 * i, 1, () => {
        path2('M0 6Q-53 -59 -1 -135Q43 -82 0 6Z', i % 2 ? '#589365' : '#8abd6a', B, 4)
        line('M0 -2L-3 -87', '#326339', 2.7)
      })
    path2('M-53 -60H53L42 2H-42Z', '#db7958', B, 4)
    box(-61, -74, 122, 23, '#f39963', B, 4, 3)
  })
}
function cast(id, x, y, s, t, o = {}) {
  if (id === 'M') {
    const a = manager(c, x, y, s, t, { ...o, talk: o.talk ? mouths[Math.floor(t * 24 + 0.001)] || 0 : 0 })
    return { x, y, s, ...a }
  }
  return sales(x, y, s, t, o)
}
function star(x, y, s) {
  group(x, y, 0, s, () =>
    path2('M0 -30 Q1 -1 23 0 Q2 1 0 30 Q-2 0 -23 0 Q-1 -1 0 -30Z', '#fffdbd', '#935425', 2),
  )
}
function studio(f) {
  bg('room0', () => {
    box(0, 0, 1280, 720, linear(0, 0, 0, 543, '#a5d9d7', '#e5f1d9'))
    windowFrame(-58, 4, 408, 371)
    box(0, 390, W, 185, '#7ba4a3')
    box(0, 385, W, 12, '#859891', '#51666a', 3)
    for (let x = 1; x < 1290; x += 48) box(x, 400, 3, 92, '#577f873d')
    plant(36, 483, 1.27)
    group(615, 88, -0.045, 1, () => {
      box(-142, -38, 301, 83, shade, null, 0, 10)
      box(-151, -46, 302, 80, '#fff4ce', ink, 5, 7)
      txt('SCRAPPY', -31, -4, 46, 'fun', te)
      txt('AI', 97, -4, 50, 'fun', red)
      tape(-138, -38, 65, -0.4)
      tape(141, -33, 65, 0.45)
    })
    box(1093, -23, 272, 553, '#496273', ink, 5, 10)
    for (let i = 0; i < 8; i++) {
      let y = 13 + 57 * i
      box(1106, y, 214, 52, '#2d4858', ink, 4, 6)
      for (let j = 0; j < 7; j++) box(1116 + 10 * j, y + 10, 6, 32, '#1f313a')
      box(1193, y + 10, 100, 31, '#1b3643', null, 0, 5)
    }
    box(0, 0, W, H, '#fff1df40')
  })
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 3; j++)
      oval(
        1206 + j * 28,
        38 + 57 * i,
        6.5,
        6.5,
        (i * 133 + j * 68 + f * (f >= 279 ? 3 : 1)) % 19 < 12
          ? f < 278
            ? '#afffe5'
            : '#ffcc70'
          : '#607a85',
      )
}
function machine(f) {
  const n = (a, h) => ease(a, h, f),
    j = (a, h) => arc(a, h, f)
  let ct = f < 2 ? 0 : f < 279 ? 1 : f >= 409 ? 1001 : Math.round(1 + 999 * n(279, 22))
  const nums = (x) => x.toLocaleString('en-US')
  const mint = '#78f5bd',
    pink = '#ff987d',
    blue = '#172939'
  group(640, 377 - 4 * j(2, 7) - 3 * j(409, 7), 0, 1, () => {
    oval(6, 213, 234, 27, shade)
    for (let e of [-1, 1]) {
      box(e * 140 - 36, 178, 72, 42, '#41515d', B, 5, 9)
    }
    box(-206, -182, 416, 394, '#a78660', B, 5, 24)
    box(-210, -199, 416, 396, '#ffedc7', B, 6, 25)
    box(-191, -180, 378, 357, '#3f5266', B, 5, 16)
    box(-181, -167, 358, 334, blue, '#15212d', 3, 11)
    for (let y = -162; y < 167; y += 5) box(-176, y, 350, 1, '#b8e8eb08')
    let flash = j(2, 10) + j(301, 9) + j(409, 10)
    txt('CUSTOMERS', 0, -143, 33, 'bold', '#e3edf2')
    group(0, -83, 0, 1 + 0.135 * flash, () => txt(nums(ct), 0, 0, 92, 'fun', mint, 'center', 306))
    if (flash > 0)
      for (let e of [-1, 1])
        group(e * ((ct >= 1000 ? 132 : 60) + 7 * flash), -86, 0, flash, () => star(0, 0, 0.65))
    line('M-159 -31H157', '#658198', 2)
    let idx = 0
    for (const [at, desc, text, clr] of [
      [93, 'PLAN', '+$10', mint],
      [157, 'SERVER', '−$12', pink],
      [226, 'NET / MO', '−$' + nums(ct * 2), '#fff6dc'],
    ]) {
      let y = idx === 2 ? 123 : 0 + 54 * idx
      if (f >= at)
        group(0, y, 0, 1 + 0.047 * j(at, 7), () => {
          if (idx === 2) {
            box(-164, -33, 324, 67, '#b83733', null, 0, 8)
          }
          txt(desc, -151, 0, idx === 2 ? 32 : 34, 'bold', '#f4fbf6', 'left', 123)
          txt(text, 149, 0, idx === 2 ? 54 : 49, 'bold', clr, 'right', 177)
        })
      else if (idx !== 2) line('M-134 ' + y + ' h77 M104 ' + y + ' h32', '#334557', 6)
      idx++
    }
  })
}
function button(f) {
  const pr = ease(401, 2, f),
    u = pr * 25,
    on = f < 403
  group(1121, 576, 0, 1, () => {
    oval(8, 47, 128, 14, shade)
    box(-108, -27, 216, 76, '#435064', B, 5, 9)
    box(-109, -39, 218, 41, '#8493a1', B, 5, 9)
    oval(0, -18, 81, 18, ink, B, 4)
    box(-65, -67 + u, 130, 51 - u, on ? '#17836a' : '#94392c', B, 5, 16)
    oval(0, -65 + u, 65, 17, on ? '#7bf9a7' : '#eb6750', B, 5)
    txt(on ? 'ADS  ON' : 'ADS  OFF', 0, 25, 39, 'bold', on ? '#b2ffd3' : '#ffdbb0')
  })
}
// Shared blocking. Camera changes in B keep the dialogue, timing and actions fixed.
function frame(f, V) {
  const b = V === 'B',
    t = f / 24
  const n = (a, h) => ease(a, h, f),
    j = (a, h) => arc(a, h, f)
  const bl = (...m) => Math.max(...m.map((z) => [1, 0.55, 0.053][Math.abs(f - z)] || 0))
  const u = n(4, 9) - n(45, 10),
    v = n(55, 10) - n(85, 8),
    h = n(125, 8) - n(151, 8),
    a = n(88, 8) - n(115, 11),
    r = n(151, 9) - n(195, 12),
    q = n(209, 9) - n(243, 11),
    w = n(264, 16) - n(348, 20),
    off = n(376, 17),
    last = n(409, 4),
    end = n(425, 11)
  function stage() {
    studio(f)
    let l = cast('L', 227, 392, 1.51, t, {
      seat: true,
      left: null,
      right: null,
      breathe: 0.7,
      talk: spk[f] === 'S',
      mood:
        f < 3
          ? 'neutral'
          : f < 52
            ? 'grin'
            : f < 125
              ? 'smile'
              : f < 156
                ? 'think'
                : f < 208
                  ? 'neutral'
                  : f < 251
                    ? 'worried'
                    : f < 264
                      ? 'smug'
                      : f < 371
                        ? 'grin'
                        : f < 410
                          ? 'neutral'
                          : f < 423
                            ? 'grin'
                            : 'worried',
      gaze: 0.91 - 0.37 * (a + r + last - end),
      down:
        0.03 + 0.7 * (a + r + last - end) + 0.7 * (n(32, 3) - n(46, 4)) + 0.67 * (n(305, 4) - n(316, 3)),
      tilt:
        -0.14 * u +
        0.1 * j(27, 14) +
        0.15 * v -
        0.13 * a +
        0.105 * h -
        0.12 * j(157, 11) +
        0.12 * r -
        0.085 * q -
        0.14 * w +
        0.08 * j(340, 13) +
        0.13 * off -
        0.17 * last +
        0.15 * end,
      blink: bl(44, 85, 134, 183, 246, 318, 360, 425),
      lift: -14 * j(4, 14) - 10 * j(24, 12) - 18 * j(276, 19) - 10 * j(341, 10) - 7 * j(410, 11),
      lean: 5 * a + 8 * r + 11 * q - 9 * w + 6 * end,
      brow: 0.3 + 0.5 * u - 0.45 * j(181, 24),
    })
    let m = cast('M', 1025, 391, 1.51, t, {
      seat: true,
      left: null,
      right: null,
      breathe: 0.48,
      talk: spk[f] === 'M',
      mood:
        f < 8
          ? 'neutral'
          : f < 47
            ? 'smile'
            : f < 157
              ? 'think'
              : f < 181
                ? 'surprise'
                : f < 252
                  ? 'worried'
                  : f < 293
                    ? 'think'
                    : f < 337
                      ? 'surprise'
                      : f < 362
                        ? 'worried'
                        : f < 409
                          ? 'stern'
                          : f < 420
                            ? 'surprise'
                            : 'sad',
      flip: true,
      gaze:
        -0.94 +
        0.61 * (n(80, 4) - n(119, 4)) +
        0.53 * (n(160, 4) - n(203, 4)) +
        0.44 * (n(221, 4) - n(247, 4)) +
        0.57 * (n(278, 6) - n(307, 4)) +
        1.73 * (n(369, 5) - n(409, 2)) +
        0.38 * last +
        0.08 * end,
      down:
        0.78 -
        0.85 * n(4, 5) +
        0.9 * (n(79, 6) - n(119, 4)) +
        0.88 * (n(164, 3) - n(202, 4)) +
        0.9 * (n(220, 5) - n(247, 6)) +
        0.72 * (n(278, 5) - n(308, 4)) +
        0.85 * n(368, 5) -
        0.08 * last +
        0.1 * end,
      blink: bl(6, 49, 105, 154, 206, 268, 308, 364, 422, 430),
      tilt:
        0.03 +
        0.1 * u -
        0.14 * v +
        0.08 * a +
        0.11 * h -
        0.1 * j(156, 24) -
        0.16 * q -
        0.07 * w +
        0.19 * j(315, 23) +
        0.1 * off -
        0.17 * last -
        0.08 * end,
      lean: -6 * v + 3 * h - 9 * q + 8 * j(299, 16) - 10 * j(318, 19) + 11 * off - 10 * last - 6 * end,
      lift: -9 * j(303, 7) + 6 * off + 9 * end,
      mouth: f >= 421 ? 'sink' : f >= 297 && f < 340 ? 'dot' : undefined,
    })
    table(503, 160)
    let g = n(339, 6) - n(354, 9)
    l.L(
      87 - 9 * u + 24 * q - 12 * w,
      535 - 337 * u - 156 * a - 103 * r - 292 * w - 90 * g - 85 * (last - end),
      15,
      500 - 146 * u - 30 * a - 132 * w,
      12,
    )
    l.R(
      374 + 47 * a + 47 * r + 18 * u + 37 * w + 13 * g,
      530 - 293 * u - 160 * a - 106 * r - 293 * w - 119 * g - 127 * (last - end),
      444 - 36 * a,
      501 - 105 * u - 32 * a - 126 * w,
      11,
    )
    m.L(901 - 25 * v - 44 * q - 9 * h, 524 - 133 * v - 64 * h - 67 * q, 857, 479 - 34 * v - 18 * q, -11)
    if (b && ((f >= 90 && f < 127) || (f >= 155 && f < 210) || (f >= 279 && f < 311)))
      box(0, 0, W, H, '#1b29499e')
    machine(f)
    button(f)
    let press = n(380, 17),
      release = n(415, 8)
    m.R(
      1229 + 28 * h - 109 * press + 57 * release,
      537 - 402 * h - 159 * press + 131 * n(397, 4) + 25 * n(401, 2) - 118 * release,
      1245 + 59 * h - 49 * press + 22 * release,
      491 - 137 * h - 178 * press + 58 * n(396, 6),
      -10,
    )
    if (f >= 403 && f < 409) rays(1124, 554, 79, 99, -2.71, 3, 0.38, red, 5)
    if (f >= 409 && f <= 418)
      for (const e of [-1, 1])
        rays(640 + e * 196, 215, 52, 78, e === 1 ? -0.9 : pi - 0.04, 3, 0.4, '#cd3b2f', 6)
    if (f >= 2 && f < 48) confetti(t, 0.095, 620, 385, 59)
    if (f >= 279 && f < 336) confetti(t, 279 / 24, 322, 344, 54)
    if (f >= 409 && f < 444) confetti(t, 409 / 24, 640, 382, 19)
  }
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.globalAlpha = 1
  let z = 1,
    x = 640,
    y = 360
  // Camera targets in stage coordinates, one row per shot.
  if (b) {
    if (f < 53) {
      z = 1 + 0.04 * n(3, 48)
    } else if (f < 90) {
      z = 1.74 + 0.07 * n(60, 27)
      x = 910
      y = 240
    } else if (f < 127) {
      z = 2.28 + 0.16 * n(90, 32)
      y = 305
    } else if (f < 155) {
      z = 1.55
      x = 876
      y = 270
    } else if (f < 210) {
      z = 2.21 + 0.13 * n(176, 29)
      y = 343
    } else if (f < 251) {
      z = 1 + 0.087 * n(214, 29)
      y = 391
    } else if (f < 279) {
      z = 1.82
      x = 362
      y = 242
    } else if (f < 311) {
      z = 1.7 + 0.081 * n(279, 29)
      y = 375
    } else if (f < 340) {
      z = 2 + 0.11 * n(312, 24)
      x = 958
      y = 240
    }
  }
  x = clamp(x, 640 / z, 1280 - 640 / z)
  y = clamp(y, 360 / z, 720 - 360 / z)
  group(640 - x * z, 360 - y * z, 0, z, stage)
  c.restore()
}

module.exports = {
  W,
  H,
  FPS,
  FRAMES,
  draw(f, variant) {
    if (!Number.isInteger(f) || f < 0 || f >= FRAMES) throw new RangeError('Frame out of range')
    frame(f, variant)
    return cv
  },
}
