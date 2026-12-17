'use strict'
const { Path2D } = require('@napi-rs/canvas')
const paths = new Map(),
  black = '#0c0908',
  clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b)),
  pi = Math.PI
function shape(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d))
  return paths.get(d)
}
// Anchor and scale, eyes, brows and lip corners in sheet space.
const pose = [
  [1049, 725, 1.01],
  [1050, 627, 1085, 627],
  [1039, 598, 12, -0.55, 1085, 598, 9, 0.39],
  [1062, 670, 20, 0.22],
]
module.exports = function salesFace(c, o = {}) {
  const [anchor, eyes, brows, mouth] = pose
  const mood = o.mood || 'smile',
    sp = mood === 'surprise',
    gr = mood === 'grin',
    sa = mood === 'sad',
    wo = mood === 'worried',
    ang = mood === 'angry',
    th = mood === 'think',
    smug = mood === 'smug',
    sm = mood === 'smile' || gr || smug
  const shut = clamp(o.blink || 0),
    lx = clamp(o.lookX ?? 0.55, -1, 1),
    ly = clamp(o.lookY || 0, -1, 1),
    b = clamp(o.brow || 0, -1, 1),
    v = clamp(o.talk || 0)
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.scale(anchor[2], anchor[2])
  c.translate(-anchor[0], -anchor[1])
  function draw(d, f, w = 0, col = black) {
    const p = shape(d)
    if (f) {
      c.fillStyle = f
      c.fill(p)
    }
    if (w) {
      c.lineWidth = w
      c.strokeStyle = col
      c.stroke(p)
    }
  }
  function g(x, y, x2, y2, ...cols) {
    const grad = c.createLinearGradient(x, y, x2, y2)
    cols.forEach((col, i) => grad.addColorStop(i / (cols.length - 1), col))
    return grad
  }
  function oval(x, y, rx, ry, f, rot = 0) {
    c.fillStyle = f
    c.beginPath()
    c.ellipse(x, y, rx, ry, rot, 0, 2 * pi)
    c.fill()
  }
  function pen(w, col = black) {
    c.strokeStyle = col
    c.lineWidth = w
    c.stroke()
  }
  function q(x, y, X, Y, endX, endY, w, col) {
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(X, Y, endX, endY)
    pen(w, col)
  }
  const [ax, ay] = anchor,
    skin = g(ax - 30, ay - 185, ax + 20, ay, '#ffd4ac', '#ffca9f', '#ffcd9f', '#ffd2ab', '#ffcb9d')
  const hair = g(
    ax - 32,
    ay - 200,
    ax - 14,
    ay - 89,
    '#211a17',
    '#615047',
    '#291e19',
    '#392e2a',
    '#201c1d',
  )
  const light = '#ffedd09c',
    shadow = '#c5764b3b'
  function ear(x, y, s = 1, rot = 0) {
    c.save()
    c.translate(x, y)
    c.rotate(rot)
    c.scale(s, s)
    draw('M17 -13C2 -45 -28 -21 -26 2C-24 24 -4 39 11 29Q13 28 14 26', skin, 5.6)
    draw('M-21 7Q-19 -18 -1 -20Q-21 -21 -21 7Z', light)
    draw('M-13 -9Q-1 -17 8 3Q2 1 4 11Q-1 7 3 1Q-4 -11 -13 -9Z', black)
    c.restore()
  }
  // Slot for face-specific hair and cheek outlines.
  function top() {
    // A high wave and a neat side part with mahogany highlights.
    draw(
      'M1006 713L996 650C983 608 999 569 1048 561Q1103 565 1100 636C1111 677 1094 714 1078 722Q1063 731 1035 719Q1020 719 1006 713Z',
      skin,
      5.4,
    )
    draw('M1004 663L1001 691Q1022 705 1040 719L1050 724Q1018 726 1006 713Z', skin)
    draw('M973 631Q985 612 1006 611Q990 619 973 631Z', '#433632')
    draw('M997 684L1006 713Q1029 729 1054 724M1024 698Q1042 726 1066 725', null, 4.7)
    draw(
      'M974 653C947 634 955 606 968 592Q978 568 1004 568Q1012 541 1050 542Q1083 542 1076 531C1097 525 1116 548 1111 564C1108 583 1097 587 1077 582L1036 575C1015 574 1005 583 1014 602Q1009 626 1013 643L1006 647Z',
      g(1010, 543, 1028, 648, '#211c18', '#4f3c32', '#211a18', '#3b302b', '#211b19'),
      5.4,
    )
    draw(
      'M970 633Q969 611 1009 606Q980 606 970 633ZM960 622Q963 592 1008 597Q980 596 960 622ZM966 603Q989 568 1013 585Q985 576 966 603ZM973 591Q990 557 1015 579Q993 568 973 591ZM983 630Q997 611 1010 612Q1000 617 983 630ZM984 640Q993 627 1010 620L988 640ZM1013 576Q1010 550 1045 546Q1014 558 1013 576ZM1026 574Q1020 554 1057 552Q1082 550 1081 532Q1085 559 1054 558Q1032 558 1026 574ZM1037 575C1055 550 1090 579 1095 539C1099 570 1060 564 1037 575ZM1060 578Q1096 567 1105 552Q1099 575 1060 578Z',
      '#110f0d',
    )
    draw(
      'M969 609L983 587L982 593L994 578L1005 578L996 584L1003 584L992 588L999 590L980 595ZM1013 573Q1020 546 1053 547L1043 550L1069 547Q1043 556 1033 566L1037 558L1025 566L1029 560ZM1077 558L1088 542L1086 550L1094 543L1092 557L1098 552L1090 566L1092 555L1079 563L1086 554Z',
      '#d4a98168',
    )
    ear(994, 659, 0.9, -0.02)
    draw(
      'M973 620L985 604L1003 600L997 604L1005 603L985 611L992 605ZM1012 572Q1027 547 1053 547L1044 549L1062 548L1048 552L1036 553L1039 551L1027 556L1029 552ZM1081 532L1090 540L1083 550L1088 539Z',
      '#f1caa240',
    )
    draw('M1023 697Q1037 713 1057 721Q1035 720 1023 697Z', black)
  }
  function features() {
    for (let i = 0; i < 2; i++) {
      const [bx, by, r, theta] = brows.slice(i * 4, i * 4 + 4),
        sign = i ? 1 : -1
      let angle = ang
        ? -0.53 * sign
        : sa || wo
          ? 0.62 * sign
          : sp
            ? 0.11 * sign
            : gr
              ? 0.23 * sign
              : theta
      let y = by - 6 * b - (sp ? 8 : gr ? 2 : th || smug ? -sign * 5 : 0) + (ang ? 5 : 0)
      if (i) y = Math.max(y, 595)
      const curve = ang ? 1 : sa || wo ? 1.7 : sp ? 6 : 4.2
      c.save()
      c.translate(bx, y + sign * 5 * (o.asym || 0))
      c.rotate(angle)
      q(-r * 0.9, 0.25 * curve, 0, -1.65 * curve, r * 0.9, 0.25 * curve, 4.2, black)
      c.restore()
      const X = eyes[i * 2] + (lx - 0.5) * 6.3,
        Y = eyes[i * 2 + 1] + ly * 7.5
      c.save()
      c.translate(X, Y)
      c.rotate(-0.065)
      if (shut < 0.89)
        oval(0, 0, i ? 4.8 : 5.12, (o.open ?? 1) * (1 - shut) * (sp ? 9 : ang ? 5.7 : 7.5), black)
      if (shut > 0.6) {
        const ry = 0,
          rad = 7
        q(-rad, ry, 0, sm ? -5 : 4, rad, ry, 3.6)
      }
      c.restore()
    }
    draw('M1073 633Q1081 645 1091 649Q1096 657 1075 660Q1089 663 1093 651Q1094 649 1083 643Z', black, 1.9)
  }
  function lips() {
    const [mx, my, r0, rot] = mouth
    c.save()
    c.translate(mx + 3 * th, my + (sa || wo ? 5 : 0))
    c.rotate(rot)
    if (o.lip !== undefined) {
      q(-16, 0, 0, o.lip, 17, -1, 4.2)
      c.restore()
      return
    }
    const teeth = sm && !smug,
      open = gr || teeth || sp || v > 0.045
    if (!open) {
      let curve = sa || wo || ang ? (sa ? -19 : -12) : sm ? 18 : th ? -3 : 0
      let radius = r0 * (sm ? 1 : th ? 0.59 : 0.87)
      q(-radius, 0, 0, curve, radius, smug ? -7 : 0, 4.1)
    } else {
      const w = (sp ? 9 : r0 * (gr || teeth ? 0.99 : 0.81)) * (1 + v * 0.06)
      const h = sp ? 13 + 9 * v : (teeth || gr ? 20 : 1.1) + (teeth || gr ? 7 : 18) * v
      c.beginPath()
      if (sp) c.ellipse(0, 4, w, h * 0.59, 0, 0, 2 * pi)
      else {
        const top = (sm ? 4 : -3) - 4 * v
        c.moveTo(-w, 0)
        c.bezierCurveTo(-0.5 * w, top, 0.5 * w, top, w, 0)
        c.bezierCurveTo(0.8 * w, top + 1.32 * h, -0.75 * w, top + 1.32 * h, -w, 0)
        c.closePath()
      }
      c.fillStyle = '#281518'
      c.fill()
      pen(6.6)
      c.save()
      c.clip()
      if (!sp && h > 6) {
        c.fillStyle = '#fffaf1'
        c.fillRect(-w - 1, -16, w * 2 + 2, (teeth ? (v < 0.1 ? 56 : 31) : 24) + 1.3 * v)
      }
      if (h > 9 && (!teeth || v > 0.14))
        oval(1, h * (sp ? 0.56 : 0.98), w * 0.86, 0.31 * h, '#f3755e', 0.17)
      c.restore()
    }
    c.restore()
  }
  top()
  features()
  lips()
  c.restore()
}
