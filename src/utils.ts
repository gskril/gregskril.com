import type { CollectionEntry } from 'astro:content'

/**
 * `started_at` from the worker is either a local wall-clock time with no timezone
 * (the earliest schedule entry) or a UTC `created_at`. Give the former a `Z` so pages,
 * which format in UTC, show that same wall-clock time.
 */
const asUtc = (s: string) => (/(Z|[+-]\d\d:\d\d)$/.test(s) ? s : `${s}Z`)

export function formatBakes(bakes: CollectionEntry<'bakes'>[]) {
  return bakes.map((bake) => {
    const startedAt = asUtc(bake.data.started_at)
    return {
      ...bake,
      data: { ...bake.data, startedAt, date: new Date(startedAt) },
    }
  })
}

export const WORKER_DOMAIN = 'baking-log-api.gregskril.com'
export const WORKER_BASE = `https://${WORKER_DOMAIN}`
