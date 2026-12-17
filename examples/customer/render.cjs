'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { createCanvas } = require('@napi-rs/canvas')
const { draw, W, H, FPS, FRAMES } = require('./scene.cjs')
const cmd = process.argv[2] || 'B'
const out = path.resolve('out')
fs.mkdirSync(out, { recursive: true })

function stills() {
  const ids = [8, 67, 113, 137, 171, 244, 266, 302, 326, 403, 409, 438]
  const sheet = createCanvas(4 * 320, 3 * 180)
  const g = sheet.getContext('2d')
  ids.forEach((f, i) => {
    const x = (i % 4) * 320,
      y = Math.floor(i / 4) * 180
    g.drawImage(draw(f, 'B'), x, y, 320, 180)
    g.fillStyle = '#122d36'
    g.fillRect(x, y, 52, 20)
    g.fillStyle = '#fff'
    g.font = '16px fbold'
    g.fillText('F' + f, x + 6, y + 16)
  })
  const file = path.join(out, 'stills.jpg')
  fs.writeFileSync(file, sheet.toBuffer('image/jpeg', 94))
  console.log(file)
}

async function render(variant) {
  const file = path.join(out, 'customer-' + variant + '.mp4')
  const args = [
    '-nostdin',
    '-v',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pixel_format',
    'rgba',
    '-framerate',
    String(FPS),
    '-video_size',
    W + 'x' + H,
    '-i',
    'pipe:0',
    '-i',
    path.join(__dirname, 'mix.m4a'),
    '-i',
    path.join(__dirname, 'customer.en.srt'),
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-map',
    '2:s',
    '-vf',
    'scale=1280:720:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v',
    'libx264',
    '-threads',
    '4',
    '-crf',
    '16',
    '-preset',
    'veryfast',
    '-colorspace',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_primaries',
    'bt709',
    '-g',
    String(FPS),
    '-c:a',
    'copy',
    '-c:s',
    'mov_text',
    '-disposition:s:0',
    '0',
    '-metadata:s:s:0',
    'language=eng',
    '-metadata:s:a:0',
    'language=eng',
    '-movflags',
    '+faststart',
    file,
  ]
  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] })
  proc.stdin.on('error', () => {}) // Failures are handled via the process result and drain.
  const result = once(proc, 'close').then(([code]) => {
    if (code !== 0) throw new Error('FFmpeg exit status ' + code)
  })
  async function stream() {
    for (let i = 0; i < FRAMES; i++) {
      const rgba = Buffer.from(draw(i, variant).data())
      if (!proc.stdin.write(rgba)) await once(proc.stdin, 'drain')
    }
    proc.stdin.end()
  }
  try {
    await Promise.all([stream(), result])
    console.log(file)
  } finally {
    if (proc.exitCode === null) proc.kill()
  }
}
if (cmd === 'stills') stills()
else if (cmd === 'A' || cmd === 'B')
  render(cmd).catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
else {
  console.error('Usage: node render.cjs [A|B|stills]')
  process.exitCode = 1
}
