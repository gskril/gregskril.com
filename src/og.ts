/**
 * Share images (Open Graph cards), rendered at build time with satori + resvg.
 * Each card is laid out at the real 1200×630 size, in the site's fonts and colors.
 * The designs were mocked up in HTML first; the coordinates here follow those mockups.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import satori from 'satori'
import sharp from 'sharp'
import wawoff2 from 'wawoff2'

import ART from './art'
import { GREG, GREG_W, GREG_H } from './portrait'
import { SCRIBBLE } from './scribble'
import { WORKER_BASE } from './utils'

export const OG_W = 1200
export const OG_H = 630

const COBALT = '#0033E6'
const CREAM = '#FFF6EA'
const CREAM2 = '#FFEED8'

/* ---------------------------------------------------------------- vnode helper */

type Child = Node | string | false | null | undefined
type Node = { type: string; props: Record<string, unknown> }
type Style = Record<string, string | number>

function h(
  type: string,
  props: Record<string, unknown> & { style?: Style },
  ...children: Child[]
): Node {
  const kids = children.filter((c) => c !== false && c != null && c !== '')
  return { type, props: { ...props, children: kids.length === 1 ? kids[0] : kids } }
}
const div = (style: Style, ...children: Child[]) =>
  h('div', { style: { display: 'flex', ...style } }, ...children)
const text = (style: Style, s: string) => div(style, s)
const img = (src: string, style: Style) =>
  h('img', { src, width: style.width, height: style.height, style })

const svgUri = (svg: string) =>
  `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

/* ---------------------------------------------------------------- line art */

// Erin's eyes from the GOOD bread logo (same as src/components/Eyes.astro). The ellipses hang below
// the 210×130 box (the site lets them overflow), so the art is drawn into a taller, padded box.
const EYES_PAD = 8
const EYES_H = 160
function eyes(size: number, left: number, top: number, rotate: number) {
  const p = EYES_PAD
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-p} ${-p} ${210 + 2 * p} ${EYES_H + 2 * p}" fill="none" stroke="${COBALT}" stroke-linecap="round">
    <path stroke-width="5" d="M21 17C24 17 27 15 30 14C35 11 40 8 45 4"/>
    <path stroke-width="5" d="M163 4C167 8 170 11 176 14C181 16 185 17 190 17"/>
    <ellipse stroke-width="6.2" fill="${CREAM}" cx="62" cy="92" rx="39" ry="62" transform="rotate(11 62 92)"/>
    <ellipse stroke-width="6.2" fill="${CREAM}" cx="146" cy="92" rx="39" ry="62" transform="rotate(11 146 92)"/>
    <g stroke-width="8" transform="translate(5 4)"><path d="M66 62L61 88"/><path d="M150 62L145 88"/></g>
  </svg>`
  const k = size / 210
  return img(svgUri(svg), {
    position: 'absolute',
    left: left - p * k,
    top: top - p * k,
    width: (210 + 2 * p) * k,
    height: (EYES_H + 2 * p) * k,
    transform: `rotate(${rotate}deg)`,
  })
}

// Erin's underline scribble. It's stretched to the given box, so the path is scaled point by point
// to keep the stroke an even 2.5px (resvg has no non-scaling-stroke).
function scribble(w: number, h: number) {
  const sx = w / 307
  const sy = h / 40
  const pad = 4
  let i = 0
  const d = SCRIBBLE.replace(/-?\d+(?:\.\d+)?/g, (n) => {
    const v = Number(n)
    const out = i % 2 === 0 ? v * sx + pad : (v + 8) * sy + pad
    i++
    return out.toFixed(2)
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 2 * pad}" height="${h + 2 * pad}"><path d="${d}" fill="none" stroke="${COBALT}" stroke-width="2.5" stroke-linecap="round"/></svg>`
  return { src: svgUri(svg), pad, w: w + 2 * pad, h: h + 2 * pad }
}
// A scribble drawn in normal flow (under a heading), like `.uline` in the mockups.
function uline(w: number) {
  const s = scribble(w, 28)
  return img(s.src, {
    width: s.w,
    height: s.h,
    margin: `${6 - s.pad}px 0 ${22 - s.pad}px ${-6 - s.pad}px`,
  })
}
// A scribble at an absolute position, like UNDER() in the mockups.
function under(w: number, left: number, top: number) {
  const hgt = Math.round(w * 0.09)
  const s = scribble(w, hgt)
  return img(s.src, {
    position: 'absolute',
    left: left - s.pad,
    top: top - s.pad,
    width: s.w,
    height: s.h,
  })
}

// Greg's line portrait, cropped to the head (same paths as the hero).
const PORTRAIT = GREG.slice(0, 6)
  .map((d) => `<path d="${d}"/>`)
  .join('')
function head(height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 438 545" fill="none" stroke="${COBALT}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">${PORTRAIT}</svg>`
  return img(svgUri(svg), { width: Math.round((height * 438) / 545), height })
}

function loaf(width: number) {
  const svg = ART.loaf
    .replaceAll('var(--ink)', COBALT)
    .replace(/var\(--paper[\w-]*\)/g, CREAM)
  const vb = svg
    .match(/viewBox="([\d.\s-]+)"/)![1]
    .split(/\s+/)
    .map(Number)
  return img(svgUri(svg), {
    width,
    height: Math.round((width * vb[3]) / vb[2]),
  })
}

/* ---------------------------------------------------------------- photos */

const photoCache = new Map<string, Promise<Buffer>>()
async function fetchPhoto(url: string) {
  if (!photoCache.has(url)) {
    photoCache.set(
      url,
      (async () => {
        let err: unknown
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const res = await fetch(url)
            if (!res.ok) throw new Error(`${res.status} fetching ${url}`)
            return Buffer.from(await res.arrayBuffer())
          } catch (e) {
            err = e
          }
        }
        throw err
      })()
    )
  }
  return photoCache.get(url)!
}

/** A bake photo from the worker, cropped to the box at 2× and inlined as a JPEG. */
export async function bakePhoto(url: string, w: number, h: number) {
  const buf = await fetchPhoto(`${WORKER_BASE}${url}`)
  const jpg = await sharp(buf)
    .rotate()
    .resize(w * 2, h * 2, { fit: 'cover' })
    .jpeg({ quality: 82 })
    .toBuffer()
  return `data:image/jpeg;base64,${jpg.toString('base64')}`
}

// A tilted photo print with the cobalt border, like the photos on the site. satori doesn't
// clip a photo to a rotated frame (it stays upright and spills past the border), so the whole
// print, shadow included, is drawn here as one PNG and placed on the card unrotated.
async function print(
  src: string,
  box: {
    left: number
    top: number
    w: number
    h: number
    rotate: number
  }
) {
  const { w, h } = box
  const rx = 12
  const t = (box.rotate * Math.PI) / 180
  const m = 48 // room for the shadow
  const bw = Math.ceil(w * Math.abs(Math.cos(t)) + h * Math.abs(Math.sin(t))) + 2 * m
  const bh = Math.ceil(w * Math.abs(Math.sin(t)) + h * Math.abs(Math.cos(t))) + 2 * m
  const shape = (inset: number, extra = '') =>
    `<rect x="${inset}" y="${inset}" width="${w - 2 * inset}" height="${h - 2 * inset}" rx="${Math.max(0, rx - inset)}" ${extra}/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${bw}" height="${bh}" viewBox="0 0 ${bw} ${bh}">
    <defs>
      <filter id="s1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
      <filter id="s2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="17"/></filter>
      <clipPath id="c">${shape(3)}</clipPath>
    </defs>
    <g transform="translate(${bw / 2} ${bh / 2}) rotate(${box.rotate}) translate(${-w / 2} ${-h / 2})">
      <g transform="translate(0 2)" filter="url(#s1)">${shape(0, 'fill="#000" fill-opacity=".1"')}</g>
      <g transform="translate(0 18)" filter="url(#s2)">${shape(14, 'fill="#000" fill-opacity=".4"')}</g>
      ${shape(0, `fill="${CREAM2}"`)}
      <image x="3" y="3" width="${w - 6}" height="${h - 6}" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)" href="${src}" xlink:href="${src}"/>
      ${shape(1.5, `fill="none" stroke="${COBALT}" stroke-width="3"`)}
    </g>
  </svg>`
  // drawn at 2x, like the photos themselves
  const png = await sharp(Buffer.from(svg), { density: 144 }).png().toBuffer()
  return img(`data:image/png;base64,${png.toString('base64')}`, {
    position: 'absolute',
    left: box.left + w / 2 - bw / 2,
    top: box.top + h / 2 - bh / 2,
    width: bw,
    height: bh,
  })
}

/* ---------------------------------------------------------------- type */

const H1: Style = {
  fontFamily: 'Pangram',
  fontWeight: 800,
  letterSpacing: '-0.012em',
  lineHeight: 1.02,
}
const KICKER: Style = {
  fontFamily: 'Pangram',
  fontWeight: 600,
  fontSize: 22,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'rgba(0,51,230,.7)',
}

function card(...children: Child[]) {
  return div(
    {
      position: 'relative',
      width: OG_W,
      height: OG_H,
      background: CREAM,
      color: COBALT,
      fontFamily: 'Compact',
      overflow: 'hidden',
    },
    ...children
  )
}

/* ---------------------------------------------------------------- cards */

// Erin's whole line drawing of Greg, as on the homepage. resvg has no non-scaling-stroke, so the
// stroke is set in drawing units to come out at `stroke` px.
function greg(height: number, stroke: number, style: Style = {}) {
  const width = Math.round((height * GREG_W) / GREG_H)
  const sw = (stroke * GREG_H) / height
  const pad = sw
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${GREG_W + 2 * pad} ${GREG_H + 2 * pad}" fill="none" stroke="${COBALT}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">${GREG.map((d) => `<path d="${d}"/>`).join('')}</svg>`
  const k = height / GREG_H
  return img(svgUri(svg), {
    width: width + 2 * pad * k,
    height: height + 2 * pad * k,
    ...style,
  })
}

/** The homepage card: the drawing of Greg and "Hi, I'm Greg.", over two lines of `lines`. */
export async function homeCard(
  lines: [string, string] = ['I bake bread and build', 'software in New York.']
) {
  return card(
    greg(500, 3.5, { position: 'absolute', left: 125, top: 65 }),
    div(
      {
        position: 'absolute',
        left: 540,
        top: 0,
        height: OG_H,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'flex-start',
      },
      text({ ...H1, fontWeight: 600, fontSize: 92 }, "Hi, I'm Greg."),
      uline(505),
      div(
        { flexDirection: 'column', fontSize: 40, lineHeight: 1.3 },
        text({}, lines[0]),
        text({}, lines[1])
      )
    )
  )
}

export async function bakeLogCard(photoUrls: string[]) {
  const boxes = [
    { left: 650, top: 70, w: 240, h: 305, rotate: -7 },
    { left: 880, top: 50, w: 240, h: 305, rotate: 5 },
    { left: 760, top: 250, w: 260, h: 325, rotate: -1.5 },
  ]
  // Oldest of the three at the back, newest on top.
  const urls = photoUrls.slice(0, 3).reverse()
  const prints = await Promise.all(
    urls.map(
      async (u, i) => await print(await bakePhoto(u, boxes[i].w, boxes[i].h), boxes[i])
    )
  )
  return card(
    text({ ...KICKER, position: 'absolute', left: 90, top: 220 }, 'Greg Skriloff'),
    text({ ...H1, position: 'absolute', left: 86, top: 260, fontSize: 120 }, 'Bake log'),
    under(500, 80, 400),
    ...prints
  )
}

type BakeCardData = {
  title: string
  date: string
  photoUrl?: string
  notes?: string | null
}

export async function bakeCard({ title, date, photoUrl, notes }: BakeCardData) {
  const size = title.length > 26 ? 64 : title.length > 14 ? 76 : 84
  const mark = div(
    { alignItems: 'center', gap: 12, fontFamily: 'Pangram', fontSize: 24 },
    loaf(46),
    "Greg's bake log"
  )
  const column = (...kids: Child[]) =>
    div(
      {
        position: 'absolute',
        left: 580,
        top: 0,
        width: 560,
        height: OG_H,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'flex-start',
      },
      text({ ...KICKER, marginBottom: 14 }, date),
      text({ ...H1, fontSize: size }, title),
      uline(Math.min(470, 140 + title.length * 34)),
      ...kids,
      mark
    )

  let photo: string | null = null
  if (photoUrl) {
    try {
      photo = await bakePhoto(photoUrl, 410, 510)
    } catch (e) {
      console.warn(`[og] falling back to the loaf for "${title}":`, e)
    }
  }

  if (photo) {
    return card(
      await print(photo, { left: 70, top: 60, w: 410, h: 510, rotate: -2.5 }),
      column()
    )
  }

  const note = notes?.trim().replace(/\s+/g, ' ')
  const short =
    note && note.length > 90
      ? `${note
          .slice(0, 88)
          .replace(/\s+\S*$/, '')
          .replace(/[,.;:]$/, '')}...`
      : note
  return card(
    div(
      {
        position: 'absolute',
        left: 110,
        top: 150,
        width: 360,
        transform: 'rotate(-8deg)',
      },
      loaf(360)
    ),
    column(
      short &&
        text(
          {
            fontSize: 30,
            lineHeight: 1.4,
            color: 'rgba(0,51,230,.85)',
            marginBottom: 30,
          },
          `“${short}”`
        )
    )
  )
}

export async function blogCard() {
  return card(
    eyes(230, 860, 185, -4),
    text({ ...KICKER, position: 'absolute', left: 90, top: 185 }, 'Greg Skriloff'),
    text({ ...H1, position: 'absolute', left: 86, top: 225, fontSize: 140 }, 'Blog'),
    under(330, 80, 380),
    text(
      { position: 'absolute', left: 90, top: 440, fontSize: 36 },
      'A few things I wrote.'
    )
  )
}

export async function articleCard({ title, date }: { title: string; date: string }) {
  return card(
    div(
      {
        position: 'absolute',
        left: 86,
        top: 60,
        width: 920,
        height: 390,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'flex-start',
      },
      text({ ...KICKER, marginLeft: 4, marginBottom: 12 }, date),
      text({ ...H1, fontSize: title.length > 70 ? 64 : 76 }, title),
      uline(300)
    ),
    div(
      { position: 'absolute', left: 90, top: 470, alignItems: 'center', gap: 22 },
      div(
        {
          width: 96,
          height: 96,
          borderRadius: 48,
          background: CREAM2,
          border: `3px solid ${COBALT}`,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
        head(84)
      ),
      text({ fontFamily: 'Pangram', fontWeight: 800, fontSize: 30 }, 'Greg Skriloff')
    ),
    eyes(120, OG_W - 70 - 120, OG_H - 40 - 120 * (130 / 210), 6)
  )
}

// /game: the bread you press, a few "+1"s floating off it, and the title.
export async function gameCard() {
  const plus = (label: string, left: number, top: number, size: number, opacity: number) =>
    text(
      { ...H1, position: 'absolute', left, top, fontSize: size, opacity },
      label
    )
  return card(
    div(
      {
        position: 'absolute',
        left: 90,
        top: 135,
        width: 380,
        height: 380,
        borderRadius: 190,
        background: CREAM2,
        border: `3px solid ${COBALT}`,
        alignItems: 'center',
        justifyContent: 'center',
      },
      div({ transform: 'rotate(-6deg)' }, loaf(250))
    ),
    // a burst of presses: bigger and darker near the bread, smaller and fainter as they rise
    plus('+1', 410, 108, 54, 1),
    plus('+1', 300, 66, 46, 0.85),
    plus('+1', 128, 92, 40, 0.7),
    plus('+1', 470, 40, 38, 0.55),
    plus('+1', 212, 22, 32, 0.45),
    plus('+1', 372, 6, 28, 0.3),
    plus('+1', 40, 30, 26, 0.25),
    div(
      {
        position: 'absolute',
        left: 570,
        top: 0,
        width: 560,
        height: OG_H,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'flex-start',
      },
      text({ ...H1, fontSize: 100 }, 'Loaf Around'),
      uline(360),
      text({ fontSize: 36, lineHeight: 1.3 }, 'Press the bread. Build a bakery.')
    )
  )
}

/* ---------------------------------------------------------------- render */

let fonts: Promise<
  { name: string; data: Buffer; weight: 400 | 600 | 800; style: 'normal' }[]
> | null = null
function loadFonts() {
  fonts ??= Promise.all(
    (
      [
        ['Pangram', 'pangram-regular', 400],
        ['Pangram', 'pangram-semibold', 600],
        ['Pangram', 'pangram-extrabold', 800],
        ['Compact', 'pangram-compact-regular', 400],
      ] as const
    ).map(async ([name, file, weight]) => ({
      name,
      weight,
      style: 'normal' as const,
      // satori can't read WOFF2, so unpack the same files the site serves (no font originals in the repo)
      data: Buffer.from(
        await wawoff2.decompress(
          await fs.readFile(path.join(process.cwd(), 'public/fonts', `${file}.woff2`))
        )
      ),
    }))
  )
  return fonts
}

export async function renderPng(node: Node) {
  const svg = await satori(node as never, {
    width: OG_W,
    height: OG_H,
    fonts: await loadFonts(),
  })
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: OG_W } }).render().asPng()
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } })
}
