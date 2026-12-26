import { defineCollection } from 'astro:content'
import { z } from 'astro/zod'
import { glob } from 'astro/loaders'
import { WORKER_BASE } from './utils'

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: 'src/content/projects' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    url: z.url(),
    homepage: z.string().optional(),
  }),
})

const articles = defineCollection({
  loader: glob({ pattern: '*.md', base: 'src/content/articles' }),
  schema: z.object({
    tags: z.array(z.string()),
    title: z.string(),
    subtitle: z.string().nullish(),
    description: z.string(),
    date: z.coerce.date(),
  }),
})

const ingredientSchema = z.object({
  id: z.string(),
  bake_id: z.string(),
  name: z.string(),
  // Nullable in the worker (`amount_value REAL`, typed `number | null`) — rows
  // predating migration 0003 have no structured amount until backfilled.
  amount_value: z.number().nullish(),
  unit: z.string().nullish(),
  note: z.string().nullish(),
  sort_order: z.number(),
  created_at: z.string(),
})

const scheduleSchema = z.object({
  id: z.string(),
  bake_id: z.string(),
  // Nullable in the worker (`occurs_at TEXT`, typed `string | null`) — an entry
  // can carry an action with no scheduled time.
  occurs_at: z.string().nullish(),
  action: z.string(),
  note: z.string().nullish(),
  sort_order: z.number(),
  created_at: z.string(),
})

const photoSchema = z.object({
  id: z.string(),
  bake_id: z.string(),
  r2_key: z.string(),
  caption: z.string().nullish(),
  created_at: z.string(),
  url: z.string(),
})

const bakeSchema = z.object({
  id: z.string(),
  title: z.string().nullish(),
  // Earliest timed schedule entry (local wall-clock, no timezone), else created_at (UTC).
  started_at: z.string(),
  notes: z.string().nullish(),
  created_at: z.string(),
  updated_at: z.string(),
  ingredients: z.array(ingredientSchema),
  schedule: z.array(scheduleSchema),
  photos: z.array(photoSchema),
})

type Bake = z.infer<typeof bakeSchema>

const bakes = defineCollection({
  loader: async () => {
    const res = await fetch(`${WORKER_BASE}/api/export`)
    const json = (await res.json()) as { bakes: Bake[] }
    return json.bakes
  },
  schema: bakeSchema,
})

export const collections = { projects, articles, bakes }
