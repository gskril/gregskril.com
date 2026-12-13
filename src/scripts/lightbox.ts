/*
  The photo lightbox, shared by the homepage pile and the bake pages (markup in
  src/components/Lightbox.astro).

  A photo lifts off the page, grows to fit the screen, and flies back to its spot on close.
  Arrow keys, the buttons, swipes and sideways trackpad swipes go through the others; Esc, a
  tap, a vertical swipe or a scroll closes it. While it's open the rest of the page is inert,
  Tab stays inside, and focus goes back to the photo afterwards.
*/

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
const CAPTION_SPACE = 64 // room under the photo for its caption, when it has one

export interface LightboxItem {
  /** the thumbnail it opens from and flies back to */
  el: HTMLElement
  /** the full size photo */
  src: string
  /** the photo's width (only the ratio matters) */
  w: number
  /** the photo's height */
  h: number
  alt: string
  caption?: string
  /** a smaller copy that's already loaded, shown while `src` loads */
  preview?: () => string
  /** the thumbnail's tilt, in degrees */
  angle?: () => number
}

export interface LightboxOptions {
  /** the photo now on screen is about to fly back to its thumbnail */
  onReturn?: (i: number) => void
}

export interface Lightbox {
  open: (i: number) => void
  isOpen: () => boolean
}

/** Where a photo sits on screen when it's open. */
interface Box {
  w: number
  h: number
  x: number
  y: number
}

export function createLightbox(
  items: LightboxItem[],
  { onReturn }: LightboxOptions = {}
): Lightbox | null {
  const closer = document.getElementById('closer')
  if (!closer || !items.length) return null
  const box: HTMLElement = closer // so the functions below know it's there
  // the rest of the markup is in Lightbox.astro alongside #closer
  const fig = document.getElementById('closer-print')!
  const img = document.getElementById('closer-img') as HTMLImageElement
  const caption = document.getElementById('closer-caption')
  const prevBtn = document.getElementById('closer-prev')!
  const nextBtn = document.getElementById('closer-next')!
  const closeBtn = document.getElementById('closer-close')!
  const count = document.getElementById('closer-count')!
  const n = items.length
  count.hidden = prevBtn.hidden = nextBtn.hidden = n < 2

  let current = -1 // the photo on screen, or -1 when closed
  let lifted: HTMLElement | null = null // the thumbnail that's hidden while its photo is out
  let closing = false
  let slide: Animation | null = null
  let pendingSteps = 0

  const wrap = (i: number) => (i + n) % n
  const setLifted = (el: HTMLElement | null) => {
    lifted?.classList.remove('lifted')
    lifted = el
    lifted?.classList.add('lifted')
  }

  /* ---------- where the photo goes ---------- */

  /** The biggest box with the photo's shape that fits the screen, centered. */
  function fit(item: LightboxItem): Box {
    const ratio = item.w / item.h
    const vw = window.innerWidth
    const vh = window.innerHeight
    const below = caption ? CAPTION_SPACE : 0
    let w = Math.min(vw * (vw < 700 ? 0.92 : 0.8), 1100)
    let h = w / ratio
    const maxH = vh * (caption ? 0.82 : 0.86) - below
    if (h > maxH) {
      h = maxH
      w = h * ratio
    }
    return { w, h, x: (vw - w) / 2, y: (vh - h - below) / 2 + (caption ? 8 : 0) }
  }

  /** The transform that puts the open photo exactly over its thumbnail. */
  function overThumbnail(item: LightboxItem, box: Box) {
    const r = item.el.getBoundingClientRect()
    const scale = item.el.offsetWidth / box.w
    const dx = r.left + r.width / 2 - (box.x + box.w / 2)
    const dy = r.top + r.height / 2 - (box.y + box.h / 2)
    return `translate(${dx}px, ${dy}px) rotate(${item.angle?.() || 0}deg) scale(${scale})`
  }

  // Refitting the open print should never reload it or its neighbours.
  function position(item: LightboxItem) {
    const t = fit(item)
    Object.assign(fig.style, {
      width: `${t.w}px`,
      height: `${t.h}px`,
      left: `${t.x}px`,
      top: `${t.y}px`,
    })
    return t
  }

  function show(i: number) {
    current = i
    const item = items[i]
    count.textContent = `${i + 1} / ${n}`
    img.alt = item.alt
    if (caption) caption.textContent = item.caption || ''
    img.src = item.preview?.() || item.src
    if (img.src !== item.src) {
      const full = new Image()
      full.onload = () => {
        if (current === i) img.src = full.src
      }
      full.src = item.src
    }
    // warm up the neighbours so going to them is instant
    if (n > 1) new Image().src = items[wrap(i + 1)].src
    if (n > 2) new Image().src = items[wrap(i - 1)].src
    return position(item)
  }

  /* ---------- open, flip through, close ---------- */

  function open(i: number) {
    if (current >= 0) return
    closing = false
    const t = show(i)
    fig.style.transition = 'none'
    fig.style.transform = overThumbnail(items[i], t)
    box.hidden = false
    setLifted(items[i].el)
    fig.getBoundingClientRect() // start from the thumbnail
    fig.style.transition = ''
    requestAnimationFrame(() => {
      if (closing || current !== i) return
      box.classList.add('open')
      fig.style.transform = 'none'
    })
    trapFocus(closeBtn)
  }

  /** Advance by a signed number of photos, using one slide for a burst of taps. */
  function step(steps: number) {
    if (current < 0 || closing || n < 2) return
    // Count taps during either half of the slide. Combine bursts so holding
    // an arrow never leaves a long queue of animations after keyup.
    if (slide) {
      pendingSteps = (pendingSteps + steps) % n
      slide.playbackRate = 3
      return
    }
    const next = wrap(current + steps)
    if (reduce.matches || !fig.animate) {
      show(next)
      return
    }
    const direction = Math.sign(steps)
    const center = { transform: 'none', opacity: 1 }
    const edge = (side: number) => ({
      transform: `translateX(${side * 70}px) rotate(${side * 2}deg)`,
      opacity: 0,
    })
    slide = fig.animate([center, edge(-direction)], {
      duration: 220,
      easing: 'ease-in',
      fill: 'forwards',
    })
    slide.onfinish = () => {
      slide?.cancel()
      show(next)
      slide = fig.animate([edge(direction), center], {
        duration: 320,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      })
      if (pendingSteps) slide.playbackRate = 3
      slide.onfinish = () => {
        slide = null
        if (pendingSteps) {
          const queued = pendingSteps
          pendingSteps = 0
          step(queued)
        }
      }
    }
  }

  function close() {
    if (current < 0 || closing) return
    closing = true
    pendingSteps = 0
    if (slide) {
      slide.onfinish = null
      slide.cancel()
      slide = null
    }
    const item = items[current]
    // after browsing, it's the photo now on screen that flies back, to its own thumbnail
    if (lifted !== item.el) {
      setLifted(item.el)
      onReturn?.(current)
    }
    box.classList.remove('open')
    fig.style.transition = ''
    fig.style.transform = overThumbnail(item, fit(item))
    let finished = false
    const done = (e?: TransitionEvent) => {
      if (finished || (e && (e.target !== fig || e.propertyName !== 'transform'))) return
      finished = true
      fig.removeEventListener('transitionend', done)
      box.hidden = true
      setLifted(null)
      current = -1
      closing = false
      releaseFocus(item.el)
    }
    fig.addEventListener('transitionend', done)
    setTimeout(() => done(), 600)
  }

  /* ---------- input ---------- */

  prevBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    step(-1)
  })
  nextBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    step(1)
  })
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    close()
  })

  window.addEventListener('keydown', (e) => {
    if (current < 0) return
    if (e.key === 'Escape') close()
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      step(e.key === 'ArrowRight' ? 1 : -1)
    }
  })

  // a tap closes; a sideways swipe goes to the next one, a vertical one closes
  let down: { x: number; y: number } | null = null
  box.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('button')) down = { x: e.clientX, y: e.clientY }
  })
  box.addEventListener('pointerup', (e) => {
    if (!down) return
    const dx = e.clientX - down.x
    const dy = e.clientY - down.y
    down = null
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) step(dx < 0 ? 1 : -1)
    else if (Math.hypot(dx, dy) < 12 || Math.abs(dy) > 80) close()
  })
  box.addEventListener('pointercancel', () => {
    down = null
  })

  // trackpads: a sideways swipe goes to the next one, scrolling closes
  let wheelLock = 0
  box.addEventListener(
    'wheel',
    (e) => {
      if (current < 0) return
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault()
        if (Math.abs(e.deltaX) > 12 && e.timeStamp > wheelLock) {
          wheelLock = e.timeStamp + 500
          step(e.deltaX > 0 ? 1 : -1)
        }
      } else if (Math.abs(e.deltaY) > 8) close()
    },
    { passive: false }
  )

  // phones: never let a swipe on the photo scroll the page underneath
  box.addEventListener(
    'touchmove',
    (e) => {
      if (current >= 0) e.preventDefault()
    },
    { passive: false }
  )

  // Keep the same photo open through rotation and mobile address bar changes.
  window.addEventListener('resize', () => {
    if (current >= 0 && !closing) position(items[current])
  })

  /* ---------- focus: the page behind is inert while it's open ---------- */

  let inerted: HTMLElement[] = []
  const focusables = () =>
    [
      ...box.querySelectorAll<HTMLElement>(
        'button, [href], [tabindex]:not([tabindex="-1"])'
      ),
    ].filter((el) => !el.hidden && el.getClientRects().length > 0)
  function keepTabInside(e: KeyboardEvent) {
    if (e.key !== 'Tab') return
    const els = focusables()
    const first = els[0]
    const last = els[els.length - 1]
    const at = document.activeElement
    if (!els.length) {
      e.preventDefault()
      box.focus({ preventScroll: true })
    } else if (e.shiftKey && (at === first || !box.contains(at))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (at === last || !box.contains(at))) {
      e.preventDefault()
      first.focus()
    }
  }
  function trapFocus(focusEl: HTMLElement) {
    inerted = [...document.body.children].filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && el !== box && !el.contains(box) && !el.inert
    )
    inerted.forEach((el) => (el.inert = true))
    document.addEventListener('keydown', keepTabInside, true)
    focusEl.focus({ preventScroll: true })
  }
  function releaseFocus(returnTo: HTMLElement) {
    inerted.forEach((el) => (el.inert = false))
    inerted = []
    document.removeEventListener('keydown', keepTabInside, true)
    if (document.contains(returnTo)) returnTo.focus({ preventScroll: true })
  }

  return { open, isOpen: () => current >= 0 }
}
