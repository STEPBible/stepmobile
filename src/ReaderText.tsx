import { observer } from 'mobx-react'
import React, { useState } from 'react'
import { Platform, StyleSheet, Text as NativeText, View } from 'react-native'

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
const PRESSED_COLOR = '#C5D8EA'

/** The number of the verse starting at this node, if any. Groups carry numbers as well as phrases. */
const verseNumbers = (node: any): number[] => {
  const number = node.numbering?.versionVerseIsStarting
  return number === undefined || number === null ? [] : [number]
}

interface BlockProps {
  content: any
  /** verse numbers from enclosing groups, to show at the start of the block's first text */
  numbers?: number[]
}

/** One block of content: a section, a group of paragraphs/lines, or a run of text. */
const ReaderBlock = observer(function ReaderBlock({ content, numbers = [] }: BlockProps) {
  if (isInline(content)) return <ReaderText nodes={[content]} numbers={numbers} />

  const children: any[] = content.contents || []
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
  return (
    <View style={content.groupType === 'indent' && { paddingLeft: INDENT * bibleStore.fontScale }}>
      <ReaderChildren nodes={children} numbers={[...numbers, ...verseNumbers(content)]} />
    </View>
  )
})

/** Children in order: consecutive inline nodes share one text block, blocks stand alone. */
function ReaderChildren({ nodes, numbers }: { nodes: any[]; numbers: number[] }) {
  const out: React.ReactNode[] = []
  let run: any[] = []
  const numbersForNext = () => (out.length ? [] : numbers)
  const flush = () => {
    if (run.length) {
      out.push(<ReaderText key={`text-${out.length}`} nodes={run} numbers={numbersForNext()} />)
    }
    run = []
  }
  nodes.forEach((node) => {
    if (isInline(node)) {
      run.push(node)
    } else {
      flush()
      out.push(<ReaderBlock key={`block-${out.length}`} content={node} numbers={numbersForNext()} />)
    }
  })
  flush()
  return <>{out}</>
}

/** A block of text. Holds which word is being pressed, to highlight it like a button. */
const ReaderText = observer(function ReaderText({ nodes, numbers }: { nodes: any[]; numbers: number[] }) {
  const [pressed, setPressed] = useState<string | undefined>()
  const spans: React.ReactNode[] = []
  numbers.forEach((number, index) => appendVerseNumber(spans, number, `n${index}`))
  nodes.forEach((node, index) => appendSpans(spans, node, `${index}`, pressed, setPressed))
  if (!spans.length) return null
  const style = {
    ...bibleStore.scaledFontSize(styles.text),
    lineHeight: LINE_HEIGHT * bibleStore.fontScale,
  }
  return <Text style={style}>{spans}</Text>
})

function appendVerseNumber(spans: React.ReactNode[], number: number, key: string) {
  // text, not a view: an inline view is always a place the line may break, which strands the
  // number at the end of a line; the word joiner then keeps it with the word that follows
  const { fontFamily, ...style } = bibleStore.scaledFontSize(styles.verseNumber)
  spans.push(
    <NativeText key={key} style={bibleStore.fontsAreReady ? { ...style, fontFamily } : style}>
      {superscript(number)}
    </NativeText>,
    WORD_JOINER
  )
}

function appendSpans(
  spans: React.ReactNode[],
  node: any,
  key: string,
  pressed: string | undefined,
  setPressed: (key: string | undefined) => void
) {
  if (node.hidden) return
  verseNumbers(node).forEach((number) => appendVerseNumber(spans, number, `${key}v`))
  if (node.type === 'group') {
    ;(node.contents || []).forEach((child: any, index: number) =>
      appendSpans(spans, child, `${key}.${index}`, pressed, setPressed)
    )
    return
  }

  if (Settings.CROSS_REFERENCES_ENABLED && node.crossReferences?.length) {
    spans.push(<Marker key={`${key}x`}><CrossReference crossReferences={node.crossReferences} /></Marker>)
    spans.push(WORD_JOINER)
  }
  const word = (node.content || '').trim()
  if (node.leading) spans.push(node.leading)
  if (node.strongs) {
    spans.push(
      <NativeText
        key={`${key}w`}
        onPress={() => openSheet('Strongs', { strongs: node.strongs })}
        onPressIn={() => setPressed(key)}
        onPressOut={() => setPressed(undefined)}
        accessibilityRole="button"
        accessibilityHint="Shows the original-language word and its definition"
        style={[underline(), pressed === key && styles.pressed]}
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

const underline = () => ({
  textDecorationLine: 'underline' as const,
  // Android's underline always uses the text colour; iOS can be told a quieter one
  textDecorationColor: Platform.OS === 'ios' ? (bibleStore.isDarkTheme ? '#666666' : '#bbbbbb') : undefined,
})

// how far a poetry indent steps in at the default text size
const INDENT = 24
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
  pressed: {
    backgroundColor: PRESSED_COLOR,
  },
  verseNumber: {
    fontSize: FontSize.MEDIUM * 1.2,
    fontFamily: FontFamily.OPEN_SANS_SEMIBOLD,
  },
  markerBox: {
    // iOS lifts the marker above the baseline; on Android a lifted inline view makes its line taller
    paddingBottom: Platform.OS === 'ios' ? 6 : 0,
  },
})

export default ReaderBlock
