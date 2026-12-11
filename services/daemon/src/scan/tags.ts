export interface ParsedTag {
  attrs: Map<string, string>
  end: number
}

function isSpace(ch: string | undefined): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f'
}

function matchesTagName(html: string, start: number, lowerTag: string): boolean {
  if (start + lowerTag.length > html.length) return false
  for (let k = 0; k < lowerTag.length; k++) {
    let c = html.charCodeAt(start + k)
    if (c >= 65 && c <= 90) c |= 32
    if (c !== lowerTag.charCodeAt(k)) return false
  }
  const next = html[start + lowerTag.length]
  return next === undefined || next === '>' || next === '/' || isSpace(next)
}

export function* iterTags(html: string, tagName: string): Generator<ParsedTag> {
  const lowerTag = tagName.toLowerCase()
  const len = html.length
  let i = 0
  while (i < len) {
    const lt = html.indexOf('<', i)
    if (lt === -1) break
    const nameStart = lt + 1
    if (!matchesTagName(html, nameStart, lowerTag)) {
      i = nameStart
      continue
    }

    let j = nameStart + lowerTag.length
    const attrs = new Map<string, string>()
    let closed = false

    while (j < len) {
      while (j < len && (isSpace(html[j]) || html[j] === '/')) j++
      if (j >= len) break
      if (html[j] === '>') {
        closed = true
        j++
        break
      }
      if (html[j] === '<') break

      const attrStart = j
      while (j < len) {
        const ch = html[j]
        if (isSpace(ch) || ch === '=' || ch === '>' || ch === '<' || ch === '/') break
        j++
      }
      const attrName = html.slice(attrStart, j).toLowerCase()

      while (j < len && isSpace(html[j])) j++

      let value = ''
      if (html[j] === '=') {
        j++
        while (j < len && isSpace(html[j])) j++
        if (j < len) {
          const quote = html[j]
          if (quote === '"' || quote === '\'') {
            const close = html.indexOf(quote, j + 1)
            if (close === -1) {
              j = len
              break
            }
            value = html.slice(j + 1, close)
            j = close + 1
          }
          else {
            const valStart = j
            while (j < len) {
              const vc = html[j]
              if (isSpace(vc) || vc === '>' || vc === '<') break
              j++
            }
            value = html.slice(valStart, j)
          }
        }
      }

      if (attrName && !attrs.has(attrName)) attrs.set(attrName, value)
    }

    if (closed) yield { attrs, end: j }
    i = j
  }
}

export function extractTitle(html: string): string | null {
  for (const { end } of iterTags(html, 'title')) {
    const limit = Math.min(html.length, end + 301)
    let lt = -1
    for (let k = end; k < limit; k++) {
      if (html[k] === '<') {
        lt = k
        break
      }
    }
    if (lt !== -1 && html.slice(lt, lt + 7).toLowerCase() === '</title') {
      let close = lt + 7
      while (close < html.length && isSpace(html[close])) close++
      if (html[close] === '>') {
        return html.slice(end, lt).trim()
      }
    }
  }
  return null
}
