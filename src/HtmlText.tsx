import React from 'react'
import { StyleProp, TextStyle } from 'react-native'

import Text from './Text'

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodeEntities(text: string) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code =
        entity[1] === 'x' || entity[1] === 'X'
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10)
      return Number.isNaN(code) ? match : String.fromCodePoint(code)
    }
    return ENTITIES[entity.toLowerCase()] ?? match
  })
}

interface Run {
  text: string
  bold: boolean
  italic: boolean
}

/**
 * Lexicon definitions only use `<br>`, `<b>` and `<i>` for formatting, plus reference and
 * language markers whose text is kept. Every other tag is dropped.
 */
export function parseSimpleHtml(html: string): Run[] {
  const runs: Run[] = []
  let bold = 0
  let italic = 0
  for (const token of html.split(/(<[^>]*>)/)) {
    if (!token) continue
    const tag = token.match(/^<\s*(\/?)\s*([a-z0-9]+)/i)
    if (!tag) {
      runs.push({ text: decodeEntities(token), bold: bold > 0, italic: italic > 0 })
      continue
    }
    const closing = tag[1] === '/'
    const name = tag[2].toLowerCase()
    if (name === 'br' || name === 'p' || name === 'div') {
      runs.push({ text: '\n', bold: false, italic: false })
    } else if (name === 'b' || name === 'strong') {
      bold = Math.max(0, bold + (closing ? -1 : 1))
    } else if (name === 'i' || name === 'em') {
      italic = Math.max(0, italic + (closing ? -1 : 1))
    }
  }
  return runs
}

export default function HtmlText({ html, style }: { html: string; style?: StyleProp<TextStyle> }) {
  const runs = parseSimpleHtml(html)
  return (
    <Text selectable style={style}>
      {runs.map((run, index) =>
        run.bold || run.italic ? (
          <Text
            key={index}
            style={{
              fontWeight: run.bold ? 'bold' : undefined,
              fontStyle: run.italic ? 'italic' : undefined,
            }}
          >
            {run.text}
          </Text>
        ) : (
          run.text
        )
      )}
    </Text>
  )
}
