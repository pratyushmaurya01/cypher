import type { GuideComponent, GuideConnection, RepositoryGuide } from './systemMapData'

export const nodeWidth = 220
const nodeHeight = 76
const columnGap = 70
const rowGap = 65

export function layout(components: GuideComponent[]) {
  const rows: GuideComponent[][] = []
  for (const kind of ['client', 'api', 'module', 'store']) {
    const section = components.filter((component) => component.kind === kind)
    for (let i = 0; i < section.length; i += 5) rows.push(section.slice(i, i + 5))
  }
  const columns = Math.max(...rows.map((row) => row.length), 1)
  return Object.fromEntries(rows.flatMap((row, y) => row.map((node, x) => [
    node.id,
    { x: (x + (columns - row.length) / 2) * (nodeWidth + columnGap), y: y * (nodeHeight + rowGap) },
  ])))
}

export function rankedLinks(guide: RepositoryGuide) {
  const priorities = ['Sends request', 'Mounts routes', 'Dispatches to', 'Uses datastore', 'Calls', 'Creates', 'Extends', 'Imports']
  const score = (link: GuideConnection) => {
    const index = priorities.indexOf(link.label)
    return index === -1 ? 4 : index
  }
  const seen = new Set<string>()
  return [...guide.connections].sort((a, b) => score(a) - score(b)).filter((link) => {
    const key = link.source + ':' + link.target
    if (link.source === link.target || seen.has(key)) return false
    seen.add(key)
    return true
  })
}
