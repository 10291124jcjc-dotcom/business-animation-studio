'use strict'
// V3.3 mill manager. Chin at (x,y). All prop endpoints and elbow controls
// use caller coordinates. Left/right refer to the screen, even when flipped.
const { Path2D } = require('@napi-rs/canvas')
const ink = '#100d0c',
  white = '#fffaf1',
  cache = new Map()
const clamp = (v) => Math.min(1, Math.max(-1, v))
const brows = {
  // Near and far brow [x,y,half-width,angle,arch], eye height, line width.
  smile: [[470, 614, 15, -0.24, 7], [514, 601, 10, 0.07, 5], 1, 4.9],
  neutral: [[471, 618, 16, -0.16, 3], [515, 606, 10, -0.05, 3], 1, 5],
  think: [[470, 609, 16, -0.21, 7], [515, 611, 10, -0.39, 2], 0.9, 5.25],
  worried: [[471, 617, 17, -0.57, 3], [516, 604, 10, 0.38, 4], 1.13, 5.2],
  sad: [[473, 618, 16, -0.64, 2], [517, 607, 10, 0.51, 3], 0.88, 5.05],
  surprise: [[470, 606, 13, -0.26, 8], [513, 595, 9, 0.09, 6], 1.33, 5.3],
  stern: [null, null, 1, 6.1],
}
module.exports = function manager(c, x, y, s, t, o = {}) {
  const mood = Object.hasOwn(brows, o.mood) ? o.mood : 'neutral',
    [near, far, eh, bw] = brows[mood]
  const side = o.flip ? -1 : 1,
    bend = o.lean || 0,
    step = o.step || 0,
    phase = 3.59 * t + 1.9
  const breath = o.breathe ?? 1,
    lift = (o.lift || 0) + 2.12 * Math.sin(phase) * breath
  const tilt = (o.tilt || 0) + 0.011 * Math.sin(phase + 0.73) * breath
  const glance = clamp((o.gaze ?? 0.65 * side) * side) - 0.65,
    down = clamp(o.down || 0)
  const close = o.blink || 0
  const f = (fill, w = 0, k = ink) => {
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    if (w) {
      c.lineWidth = w
      c.strokeStyle = k
      c.stroke()
    }
  }
  function path(d, fill = null, w = 0, k = ink) {
    let a = cache.get(d)
    if (!a) {
      a = new Path2D(d)
      cache.set(d, a)
    }
    if (fill) {
      c.fillStyle = fill
      c.fill(a)
    }
    if (w) {
      c.lineWidth = w
      c.strokeStyle = k
      c.stroke(a)
    }
  }
  function oval(a, b, rx, ry, col = ink, r = 0, w = 0) {
    c.beginPath()
    c.ellipse(a, b, rx, ry, r, 0, 2 * Math.PI)
    f(col, w)
  }
  function q(a, b, u, v, i, j, w, k = ink) {
    c.beginPath()
    c.moveTo(a, b)
    c.quadraticCurveTo(u, v, i, j)
    f(null, w, k)
  }
  function shade(a, b, i, j, ...cols) {
    const g = c.createLinearGradient(a, b, i, j)
    cols.forEach((color, n) => g.addColorStop(n / (cols.length - 1), color))
    return g
  }
  // Shoulder anchors follow the same shear as the sweater.
  const shoulder = (i) => [i * 59 + bend * (1 - 25 / 144), 25 + lift]
  function arm(i, u, v, dx = null, dy = null, hook = 0) {
    const [sx, sy] = shoulder(i),
      ax = x + sx * s,
      ay = y + sy * s
    const mx = dx ?? (ax + u) * 0.5 + i * Math.max(20, 44 * s - 0.12 * Math.abs(ax - u))
    const my = dy ?? (ay + v) * 0.5 + Math.min(65, 25 * s + 0.15 * Math.abs(ax - u))
    c.save()
    c.lineCap = c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(ax, ay)
    c.quadraticCurveTo(mx, my, u, v)
    if (hook) c.quadraticCurveTo(u + 0.3 * hook, v - 5, u + hook, v - 4)
    f(null, 6.4 * s)
    c.restore()
  }
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.lineCap = c.lineJoin = 'round'
  if (!o.seat) {
    oval(0, 208, 87 + Math.abs(step) * 11, 14, '#1a192226')
    for (const i of [-1, 1]) {
      const stride = Math.max(0, i * step),
        foot = i * (30 + step * 24) + 5 * step,
        h = 208 - stride * 23
      c.beginPath()
      c.moveTo(30 * i, 130 + lift)
      c.quadraticCurveTo(30 * i + step * 13, 174 - 9 * Math.abs(step), foot, h)
      c.lineTo(foot + 16 * i, h - 5 * stride)
      f(null, 6.35)
    }
  }
  for (const i of [-1, 1]) {
    if ((i < 0 ? o.left : o.right) === undefined) {
      const [sx, sy] = shoulder(i)
      q(sx, sy, 120 * i + bend * 0.61, 63 + lift, 62 * i + bend * 0.27, 108 + lift, 6.35)
    }
  }
  c.save()
  c.translate(0, lift)
  c.transform(1, 0, -bend / 144, 1, bend, 0)
  // Olive V-neck, ribbed edging, white shirt and dark tie.
  path(
    'M-66 137 C-68 128 -71 70 -63 31 Q-57 1 -42 -18 Q-12 -36 43 -13 Q65 10 64 65 L63 134 Q63 142 55 143 Q33 148 -7 148 Q-60 148 -65 141Z',
    shade(-37, -10, 14, 139, '#60582b', '#6b6231', '#77703a'),
    5.45,
  )
  path('M-46 -12 Q-24 26 1 51 Q23 25 43 -10Z', white, 4.25)
  path('M-13 12L0 0L12 12L7 23L12 39L1 50L-10 39L-6 23Z', '#201a19', 3.5)
  path('M-13 12L0 0L12 12L7 23H-6Z', '#2b2522', 3.3)
  path('M-43 -12L-20 25L0 0L21 24L42 -10Z', white, 3.65)
  path(
    'M-44 -9 Q-24 27 1 51 Q24 26 42 -9 L50 3 Q28 45 1 69 Q-29 44 -51 3Z',
    shade(-29, -5, 2, 65, '#585127', '#706935'),
    2.65,
  )
  path('M-46 1 Q-23 42 1 63 Q29 36 45 2', null, 1.55, '#97885288')
  c.restore()
  c.translate(bend, lift + (o.nod || 0))
  c.rotate(tilt)
  c.scale(side, 1.03)
  c.translate(-478, -726)
  const skin = shade(440, 575, 485, 726, '#ffd1a7', '#ffca9e', '#ffd2aa')
  const hair = shade(417, 551, 442, 661, '#443731', '#292120', '#413630', '#251f1d')
  // Head, jaw, rear quiff and side part. The jaw overlaps the collar.
  path(
    'M390 654 C374 658 369 631 377 609 Q385 580 407 574 Q415 553 445 555 Q467 545 484 554 C497 548 519 555 523 579 Q542 592 535 616Z',
    hair,
    5.35,
  )
  path(
    'M401 655 Q403 592 436 572 Q461 560 483 563 C508 562 525 574 533 608 L539 628 Q554 654 557 675 C562 709 527 726 482 726 Q447 726 430 709 Q398 701 401 655Z',
    skin,
    5.4,
  )
  path('M432 701 Q454 730 514 719 Q539 713 550 700 Q535 724 480 723 Q447 723 432 701Z', '#be6a4320')
  path('M516 580 Q529 592 533 622 Q524 594 516 580Z', '#fff2c679')
  path(
    'M384 653 C370 646 367 621 375 609 Q373 585 399 573 Q404 556 431 555 Q436 539 458 538 Q480 538 486 555 Q489 567 476 572 Q457 569 448 577 Q439 584 426 580 C412 582 407 599 414 610 C420 620 433 627 438 640 Q440 654 444 664 L431 671 Q419 654 397 667Z',
    hair,
    4.55,
  )
  path(
    'M380 600 Q397 575 421 584 Q404 574 380 600 M379 614 Q389 593 414 595 Q396 599 379 614 M385 628 Q398 608 415 609 Q401 614 385 628 M405 569 Q420 555 434 564 Q416 561 405 569 M440 558 Q455 532 476 551 Q459 542 440 558 M446 568 Q461 547 476 568 Q460 556 446 568 M488 556 Q507 554 517 570 Q507 561 488 556',
    '#897163',
  )
  path(
    'M373 622 Q383 593 412 593 M375 607 Q389 585 414 587 M379 596 Q398 571 423 580 M395 575 Q415 568 430 577 M380 644 Q386 617 414 604 M391 654 Q395 630 414 617 M432 557 Q435 551 438 550 M424 575 Q430 563 432 560 M440 569 Q452 545 471 556 Q480 560 481 569 M452 571 Q467 556 473 571 M488 556 Q507 556 520 576',
    null,
    2.5,
  )
  path(
    'M376 631 Q381 605 409 598 Q384 610 376 631 M385 640 Q397 611 416 613 Q397 618 385 640 M434 571 Q439 548 465 546 Q443 553 434 571 M428 662 Q425 652 431 643 Q430 653 438 663',
    '#0f0c0b',
  )
  // Red pencil tucked behind the near ear.
  path(
    'M379.7 676.3 L422 620 L439.5 609.5 L432.4 627.2 L389 684 C384.4 688.2 375.8 682.7 379.7 676.3Z',
    '#e92410',
    4.05,
  )
  path('M387 671L424 622L427 624L390 673Z', '#ff6c2b')
  path('M422 620L439.5 609.5L432.4 627.2Z', '#ffd384', 2.55)
  path('M432 614L439.5 609.5L436 618Z', ink)
  path('M379.6 676L385 669L394.5 676L389 684 Q386 687 381 683 Q377.5 680 379.6 676Z', '#e89e8e', 3.25)
  path('M382 673L385 669L394.5 676L391 680Z', '#f5bc4e', 2.05)
  path(
    'M434 667 Q424 652 408 659 C389 666 393 694 409 705 Q424 715 435 704',
    shade(399, 666, 426, 704, '#ffcea4', '#ffd6ae', '#ffcc9a'),
    5.1,
  )
  path('M405 680 Q414 663 426 677 Q417 666 405 680Z', '#f6996c83')
  path('M407 674 Q420 660 429 679 Q417 667 407 674Z', ink)
  // Expression. The extra stern pose matches the reference sheet.
  c.save()
  c.translate(glance * 1.6, -5.1 * clamp(o.brow || 0) + down * 1.35)
  if (mood === 'stern') {
    path('M451 625 C459 617 495 633 489 615 M505 612 Q511 622 518 603 Q523 592 528 597', null, 5.9)
  } else {
    for (const [bx, by, r, a, h] of [near, far]) {
      c.save()
      c.translate(bx, by + (bx < 493 ? 1 : -1) * (o.asym || 0) * 6)
      c.rotate(a)
      q(-r, h * 0.5, 0, -h * 1.5, r, h * 0.5, bw)
      c.restore()
    }
  }
  c.restore()
  for (const [a, b] of [
    [487.6, 640.4],
    [523.2, 625.1],
  ]) {
    const xx = a + glance * (a > 500 ? 4.4 : 8.1),
      yy = b + (a > 500 ? 5.5 : 7.7) * down
    if (close > 0.65) q(xx - 7, yy + 1, xx, yy - 4, xx + 7, yy - 2, 3.9)
    else oval(xx, yy, 4.65, 7.54 * eh * (1 - close) * (o.open ?? 1), ink, -0.23)
  }
  c.save()
  c.translate(glance * 2.8, down * 2.8)
  path('M508.5 638 C519 644 536.8 646.5 525.6 657 Q521.7 661 515.1 662', null, 4.12)
  c.restore()
  c.save()
  c.translate(518 + glance * 1.65, 682 + down * 1.3)
  c.rotate(-0.31)
  if (o.mouth === 'fake') {
    path('M-20 -6Q-4 0 14 -4Q10 14 -4 13Q-18 12 -20 -6Z', white, 3.8)
    q(-19, -1, -2, 5, 11, 1, 1.45)
  } else if (o.mouth === 'flat') q(-13, 1, -1, 2, 13, 1, 4)
  else if (o.mouth === 'smile') q(-18, -5, 0, 16, 16, -5, 4)
  else if (o.mouth === 'sink') q(-17, 7, -2, -15, 14, 5, 4)
  else if (o.mouth === 'dot') oval(0, 1, 6.8, 7.6, '#522329', 0, 3.2)
  else if (o.mouth === 'pinch') q(-10, 3, 0, -2, 7, 0, 4.5)
  else if (mood === 'surprise') oval(0, 1, 8.2, 10.2, '#562623', 0, 3.9)
  else if ((o.talk || 0) > 0.02) {
    c.scale(1, 0.4 + 0.65 * o.talk)
    path('M-17 -5 Q0 -2 17 -5 Q14 13 0 13 Q-13 13 -17 -5Z', '#472121', 3.8)
    path('M-13 -3Q0 0 13 -3L11 1Q0 4 -11 1Z', white)
    path('M-7 9 Q0 4 7 9 Q0 13 -7 9', '#f27f68')
  } else if (mood === 'smile') q(-20, -5, 0, 17, 17, -5, 4.05)
  else if (mood === 'neutral') q(-14, 1, 0, 3, 13, 1, 3.9)
  else if (mood === 'think') q(-13, 3, 1, 0, 10, -2, 3.9)
  else if (mood === 'worried') q(-14, 5, -1, -9, 15, 3, 3.7)
  else if (mood === 'sad') q(-17, 6, 0, -14, 16, 5, 3.9)
  else q(-16, 2, -2, -6, 16, 0, 3.65)
  c.restore()
  c.restore()
  const L = (...v) => arm(-1, ...v),
    R = (...v) => arm(1, ...v)
  if (o.left) L(...o.left)
  if (o.right) R(...o.right)
  return { x, y, s, arm, L, R }
}
