/* Erin's googly eyes: they watch your cursor (or glance at taps), look around and blink. */
;(() => {
  'use strict'
  const $ = (s: string) => document.querySelector<HTMLElement>(s)

  const eyes = $('#eyes'),
    pupils = $('#pupils')
  if (!eyes || !pupils) return
  const word = $('#a-word') || eyes
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let lastMove = 0,
    idleTimer = 0
  const look = (dx: number, dy: number) => {
    pupils.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`
  }
  const lookAt = (cx: number, cy: number) => {
    const r = eyes.getBoundingClientRect()
    const vx = cx - (r.left + r.width / 2),
      vy = cy - (r.top + r.height * 0.6)
    const l = Math.hypot(vx, vy) || 1,
      reach = Math.min(1, l / 240)
    look((vx / l) * 10 * reach, (vy / l) * 13 * reach + 2)
  }
  let visible = true
  let frame = 0
  let x = 0,
    y = 0
  const active = () => visible && !document.hidden && !reduce.matches
  const track = (e: PointerEvent) => {
    if (!active()) return
    // Follow a mouse or pen continuously, but only glance at the initial touch.
    if (e.pointerType === 'touch' ? e.type !== 'pointerdown' : e.type !== 'pointermove')
      return
    lastMove = performance.now()
    x = e.clientX
    y = e.clientY
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        if (active()) lookAt(x, y)
      })
  }
  window.addEventListener('pointermove', track, { passive: true })
  window.addEventListener('pointerdown', track, { passive: true })
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    }).observe(eyes)
  }
  reduce.addEventListener?.('change', () => look(0, 2))
  word.addEventListener('pointerenter', () => eyes.classList.add('surprised'))
  word.addEventListener('pointerleave', () => eyes.classList.remove('surprised'))
  /* when nobody is moving a cursor, look around now and then */
  const idle = () => {
    idleTimer = window.setTimeout(idle, 1800 + Math.random() * 2600)
    if (!active() || performance.now() - lastMove < 3500) return
    const a = Math.random() * Math.PI * 2,
      k = Math.random() < 0.3 ? 0 : 0.5 + Math.random() * 0.5
    look(Math.cos(a) * 10 * k, Math.sin(a) * 12 * k + 2)
  }
  if (!fine.matches) idle()
  else look(0, 2)
  fine.addEventListener &&
    fine.addEventListener('change', () => {
      clearTimeout(idleTimer)
      if (!fine.matches) idle()
    })
  /* and blink */
  const blink = () => {
    setTimeout(blink, 2600 + Math.random() * 4200)
    if (!active()) return
    eyes.classList.add('blink')
    setTimeout(() => eyes.classList.remove('blink'), 120)
  }
  setTimeout(blink, 2200)
})()
