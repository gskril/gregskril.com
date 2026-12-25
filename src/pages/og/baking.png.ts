import { sortedBakes } from '../../bakes'
import { bakeLogCard, renderPng } from '../../og'

// Each bake's first photo, newest first; the card shows the first three.
export async function GET() {
  const bakes = await sortedBakes()
  const urls = bakes.flatMap((b) => (b.data.photos[0] ? [b.data.photos[0].url] : []))
  return renderPng(await bakeLogCard(urls))
}
