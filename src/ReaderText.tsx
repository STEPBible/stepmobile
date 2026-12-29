import { observer } from 'mobx-react'
import React, { useState } from 'react'
import { Platform, StyleSheet, Text as NativeText, useWindowDimensions, View } from 'react-native'

import bibleStore from './BibleStore'
import { FontFamily, FontSize, Margin, Settings } from './Constants'
import CrossReference from './CrossReference'
import Footnote from './Footnote'
import { openSheet } from './navigation'
import Text from './Text'

/**
 * Renders Bible content (sections, paragraphs, poetry lines and the phrases inside them).
 *
 * Each run of text is ONE native text block whose words are nested spans, so the platform's text
 * engine does the line breaking. The previous renderer made every word its own flex-wrapped view,
 * which cost thousands of native views per chapter. Only footnote and cross-reference markers,
 * which need their own touch target and vertical offset, are inline views.
 */

/** Groups that style or wrap words within a line; everything else starts a new block. */
const INLINE_GROUPS = new Set([
  'bold',
  'divineName',
  'emphasis',
  'italic',
  'link',
  'person',
  'sela',
  'translationChange',
])

const isInline = (node: any) =>
  node.type === 'phrase' || !('type' in node) || (node.type === 'group' && INLINE_GROUPS.has(node.groupType))

const WORD_JOINER = '\u2060'
const NBSP = '\u00a0'
// the size of the space after a verse number, which is about a quarter as wide
const VERSE_NUMBER_GAP = FontSize.MEDIUM * 0.8
// behind the word whose definition is open
const SELECTED_COLOR = { light: '#C5D8EA', dark: '#2F4A66' }

/** The number of the verse starting at this node, if any. Groups carry numbers as well as phrases. */
const verseNumbers = (node: any): number[] => {
  const number = node.numbering?.versionVerseIsStarting
  return number === undefined || number === null ? [] : [number]
}

/** How a run of words is set, from the groups around it. */
interface Format {
  italic?: boolean
  bold?: boolean
  /** the divine name, set in small capitals: LORD (YHWH) as distinct from Lord */
  smallCaps?: boolean
}

const formatInside = (group: any, format: Format): Format => {
  switch (group.groupType) {
    case 'italic':
    case 'emphasis':
      return { ...format, italic: true }
    case 'bold':
      return { ...format, bold: true }
    case 'divineName':
      return { ...format, smallCaps: true }
    default:
      return format
  }
}

interface BlockContext {
  /** verse numbers from enclosing groups, to show at the start of the block's first text */
  numbers?: number[]
  /** inside poetry, how many steps the line is indented; undefined in prose */
  poetryLevel?: number
}

/** One block of content: a section, a group of paragraphs/lines, or a run of text. */
const ReaderBlock = observer(function ReaderBlock({
  content,
  numbers = [],
  poetryLevel,
}: BlockContext & { content: any }) {
  if (isInline(content)) {
    return <ReaderText nodes={[content]} numbers={numbers} poetryLevel={poetryLevel} />
  }

  const children: any[] = content.contents || []
  const scale = bibleStore.fontScale
  const allNumbers = [...numbers, ...verseNumbers(content)]
  if (content.type === 'section') {
    return (
      <View style={styles.section}>
        {content.title ? (
          <Text style={bibleStore.scaledFontSize(styles.title)}>{content.title}</Text>
        ) : null}
        <ReaderChildren nodes={children} numbers={numbers} />
      </View>
    )
  }
  switch (content.groupType) {
    case 'title':
      return <ReaderText nodes={children} numbers={allNumbers} isTitle />
    case 'lineGroup':
      // a stanza: set in from the prose around it, with a gap before whatever follows
      return (
        <View style={{ paddingLeft: POETRY_MARGIN * scale, marginBottom: STANZA_GAP * scale }}>
          <ReaderChildren nodes={children} numbers={allNumbers} poetryLevel={0} />
        </View>
      )
    case 'indent':
      return (
        <View style={{ paddingLeft: INDENT * scale }}>
          <ReaderChildren
            nodes={children}
            numbers={allNumbers}
            poetryLevel={poetryLevel === undefined ? undefined : poetryLevel + 1}
          />
        </View>
      )
    default:
      return (
        <View>
          <ReaderChildren nodes={children} numbers={allNumbers} poetryLevel={poetryLevel} />
        </View>
      )
  }
})

/** Children in order: consecutive inline nodes share one text block, blocks stand alone. */
function ReaderChildren({ nodes, numbers = [], poetryLevel }: BlockContext & { nodes: any[] }) {
  const out: React.ReactNode[] = []
  let run: any[] = []
  let pending = numbers
  const takeNumbers = () => {
    const taken = pending
    pending = []
    return taken
  }
  const flush = () => {
    if (run.length) {
      out.push(
        <ReaderText key={out.length} nodes={run} numbers={takeNumbers()} poetryLevel={poetryLevel} />
      )
    }
    run = []
  }
  nodes.forEach((node, index) => {
    if (isInline(node)) {
      run.push(node)
      return
    }
    flush()
    if (node.groupType === 'title' && index < nodes.length - 1) {
      // a psalm's title stands above verse 1, so its number moves to the text that follows
      pending = [...pending, ...verseNumbers(node)]
      out.push(<ReaderBlock key={out.length} content={{ ...node, numbering: undefined }} />)
      return
    }
    out.push(
      <ReaderBlock key={out.length} content={node} numbers={takeNumbers()} poetryLevel={poetryLevel} />
    )
  })
  flush()
  return <>{out}</>
}

interface TextProps extends BlockContext {
  nodes: any[]
  isTitle?: boolean
}

/**
 * A block of text. Holds which of its words has its definition open, to highlight it. Nothing is
 * highlighted on touch-down, so words don't flash when a scroll or swipe starts on them.
 */
const ReaderText = observer(function ReaderText({ nodes, numbers = [], poetryLevel, isTitle }: TextProps) {
  const [selected, setSelected] = useState<string | undefined>()
  const window = useWindowDimensions()
  const spans: React.ReactNode[] = []
  const add = { spans, selected, setSelected }
  numbers.forEach((number, index) => appendVerseNumber(spans, number, `n${index}`))
  nodes.forEach((node, index) => appendSpans(add, node, `${index}`, { italic: isTitle }))
  if (!spans.length) return null

  const scale = bibleStore.fontScale
  const style = {
    ...bibleStore.scaledFontSize(isTitle ? styles.psalmTitle : styles.text),
    lineHeight: LINE_HEIGHT * scale,
    ...(bibleStore.isRightToLeft ? styles.rightToLeft : undefined),
  }
  if (poetryLevel === undefined) return <Text style={style}>{spans}</Text>

  // lines with and without a verse number get the same baseline if both contain its font
  const evenBaseline = <NativeText style={verseNumberStyle()}>{NBSP}</NativeText>
  const lineWidth =
    window.width - 2 * Margin.LARGE - (POETRY_MARGIN + INDENT * poetryLevel) * scale
  const charactersPerLine =
    lineWidth / (FontSize.MEDIUM * WIDEST_AVERAGE_CHARACTER * scale * window.fontScale)
  if (textLength(spans) < charactersPerLine) {
    return (
      <Text style={style}>
        {spans}
        {evenBaseline}
      </Text>
    )
  }

  // Wrapped poetry continues deeper than any new line starts, so the two can't be confused. React
  // Native text has no hanging indent, so a line too long to fit is laid out in pieces: the words sure to
  // fit on its first row together, for speed, then the rest one by one.
  const hang = INDENT * Math.max(2 - poetryLevel, 1) * scale
  return (
    <View style={[styles.wrappedLine, { paddingLeft: hang }]}>
      {splitLine(spans, charactersPerLine).map((word, index) => (
        <Text
          key={index}
          style={[style, { marginLeft: index ? 0 : -hang, marginRight: PIECE_MARGIN * scale }]}
        >
          {word}
          {PIECE_END}
        </Text>
      ))}
    </View>
  )
})

/** How many characters some spans show; a marker counts as two. */
function textLength(span: React.ReactNode): number {
  if (typeof span === 'string') return span.length
  if (Array.isArray(span)) return span.reduce((sum: number, child) => sum + textLength(child), 0)
  if (!React.isValidElement<{ children?: React.ReactNode }>(span)) return 0
  return span.type === Marker ? 2 : textLength(span.props.children)
}

/** Splits a line at its spaces, except that the words within the first `length` stay together. */
function splitLine(spans: React.ReactNode[], length: number): React.ReactNode[][] {
  const words: React.ReactNode[][] = [[]]
  spans.forEach((span) => {
    if (typeof span !== 'string') {
      words[words.length - 1].push(span)
      return
    }
    span.split(' ').forEach((part, index) => {
      if (index) words.push([])
      if (part) words[words.length - 1].push(part)
    })
  })
  const pieces: React.ReactNode[][] = []
  let used = 0
  words.filter((word) => word.length).forEach((word) => {
    used += textLength(word) + 1
    if (pieces.length && used < length) pieces[0].push(' ', ...word)
    else pieces.push(word)
  })
  return pieces
}

/** A nested span's font, left out until the bundled fonts have loaded (see Text). */
const font = (fontFamily: FontFamily) => (bibleStore.fontsAreReady ? { fontFamily } : undefined)

const verseNumberStyle = () => ({
  fontSize: FontSize.MEDIUM * 1.2 * bibleStore.fontScale,
  ...font(FontFamily.OPEN_SANS_SEMIBOLD),
})

function appendVerseNumber(spans: React.ReactNode[], number: number, key: string) {
  // text, not a view: an inline view is always a place the line may break, which strands the
  // number at the end of a line. The small non-breaking space sets it off from the word that
  // follows and keeps the two together.
  spans.push(
    <NativeText key={key} style={verseNumberStyle()}>
      {superscript(number)}
    </NativeText>,
    <NativeText key={`${key}s`} style={{ fontSize: VERSE_NUMBER_GAP * bibleStore.fontScale }}>
      {NBSP}
    </NativeText>
  )
}

/** Words in the font their format calls for. */
function formatted(text: string, format: Format, key: string): React.ReactNode {
  const style = format.bold
    ? font(FontFamily.CARDO_BOLD)
    : format.italic
      ? font(FontFamily.CARDO_ITALIC)
      : undefined
  if (!format.smallCaps && !style) return text
  // small capitals: lowercase letters become smaller capitals
  const content = format.smallCaps
    ? text.split(/(\p{Ll}+)/u).map((part, index) =>
        index % 2 ? (
          <NativeText key={index} style={{ fontSize: FontSize.MEDIUM * 0.8 * bibleStore.fontScale }}>
            {part.toUpperCase()}
          </NativeText>
        ) : (
          part
        )
      )
    : text
  return (
    <NativeText key={key} style={style}>
      {content}
    </NativeText>
  )
}

interface SpanTarget {
  spans: React.ReactNode[]
  selected: string | undefined
  setSelected: (key: string | undefined) => void
}

function appendSpans(target: SpanTarget, node: any, key: string, format: Format) {
  if (node.hidden) return
  const { spans, selected, setSelected } = target
  verseNumbers(node).forEach((number) => appendVerseNumber(spans, number, `${key}v`))
  if (node.type === 'group') {
    ;(node.contents || []).forEach((child: any, index: number) =>
      appendSpans(target, child, `${key}.${index}`, formatInside(node, format))
    )
    return
  }

  if (Settings.CROSS_REFERENCES_ENABLED && node.crossReferences?.length) {
    spans.push(<Marker key={`${key}x`}><CrossReference crossReferences={node.crossReferences} /></Marker>)
    spans.push(WORD_JOINER)
  }
  const word = formatted((node.content || '').trim(), format, `${key}w`)
  if (node.leading) spans.push(node.leading)
  if (node.strongs) {
    spans.push(
      <NativeText
        key={`${key}w`}
        onPress={() => {
          setSelected(key)
          openSheet('Strongs', { strongs: node.strongs, onClose: () => setSelected(undefined) })
        }}
        // iOS otherwise lays its own grey box over a touched word
        suppressHighlighting
        accessibilityRole="button"
        accessibilityHint="Shows the original-language word and its definition"
        style={[underline(), selected === key && selectedStyle()]}
      >
        {word}
      </NativeText>
    )
  } else {
    spans.push(word)
  }
  if (node.trailing) spans.push(node.trailing)
  if (Settings.FOOTNOTES_ENABLED && node.notes?.length) {
    spans.push(WORD_JOINER)
    spans.push(<Marker key={`${key}n`}><Footnote notes={node.notes} /></Marker>)
    spans.push(WORD_JOINER)
  }
  // a plain space lets the text engine break the line between words
  if (node.spaceAfter !== false) spans.push(' ')
}

const SUPERSCRIPT_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** Verse numbers sit raised, like the printed page, using the font's superscript digits. */
const superscript = (value: number) =>
  String(value).replace(/\d/g, (digit) => SUPERSCRIPT_DIGITS[Number(digit)])

/** A tappable marker (footnote, cross-reference) laid inline with the text. */
function Marker({ children }: { children: React.ReactNode }) {
  return <View style={styles.markerBox}>{children}</View>
}

const selectedStyle = () => ({
  backgroundColor: SELECTED_COLOR[bibleStore.isDarkTheme ? 'dark' : 'light'],
})

const underline = () => ({
  textDecorationLine: 'underline' as const,
  // Android's underline always uses the text colour; iOS can be told a quieter one
  textDecorationColor: Platform.OS === 'ios' ? (bibleStore.isDarkTheme ? '#666666' : '#bbbbbb') : undefined,
})

// poetry, at the default text size: how far it is set in from prose, how far each indent steps in,
// and the gap after a stanza
const POETRY_MARGIN = 12
const INDENT = 24
const STANZA_GAP = 14
// the gap between words laid out one by one, at the default text size
const WORD_SPACE = 6
// Android can draw a piece of text a fraction narrower than it was measured, which pushes its last
// word onto a second row that is never shown. Ending each piece with a space, which may overflow
// harmlessly, leaves room for that; the space (a quarter of the text size) is part of the gap.
const PIECE_END = Platform.OS === 'android' ? ' ' : null
const PIECE_MARGIN = Platform.OS === 'android' ? WORD_SPACE - FontSize.MEDIUM / 4 : WORD_SPACE
// ems per character, erring wide, to judge whether a line fits: a wrong guess only costs some speed
const WIDEST_AVERAGE_CHARACTER = 0.5
// the height of a line of text at the default text size
const LINE_HEIGHT = FontSize.MEDIUM * 1.65

const styles = StyleSheet.create({
  section: {
    marginBottom: Margin.SMALL,
  },
  title: {
    fontFamily: FontFamily.OPEN_SANS_SEMIBOLD,
    fontSize: FontSize.MEDIUM * 0.8,
    marginBottom: Margin.SMALL,
  },
  text: {
    fontFamily: FontFamily.CARDO,
    fontSize: FontSize.MEDIUM,
  },
  rightToLeft: {
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  wrappedLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
  },
  // the heading some psalms carry in the text itself, such as "A Psalm of David."
  psalmTitle: {
    fontFamily: FontFamily.CARDO_ITALIC,
    fontSize: FontSize.MEDIUM * 0.9,
  },
  markerBox: {
    // iOS lifts the marker above the baseline; on Android a lifted inline view makes its line taller
    paddingBottom: Platform.OS === 'ios' ? 6 : 0,
  },
})

export default ReaderBlock
