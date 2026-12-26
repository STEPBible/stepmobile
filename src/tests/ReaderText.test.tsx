import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { runInAction } from 'mobx'
import React from 'react'

import bibleStore from '../BibleStore'
import { FontSize } from '../Constants'
import { openSheet } from '../navigation'
import ReaderBlock from '../ReaderText'

jest.mock('../navigation', () => ({ openSheet: jest.fn() }))

const phrase = (content: string, extras: object = {}) => ({ type: 'phrase', content, ...extras })
const group = (groupType: string, contents: any[], extras: object = {}) => ({
  type: 'group',
  groupType,
  contents,
  ...extras,
})
const startsVerse = (number: number) => ({ numbering: { versionVerseIsStarting: number } })

/** All the text on screen, without the invisible characters that control line breaking. */
function shownText(node: any = screen.toJSON()): string {
  if (!node) return ''
  if (typeof node === 'string') return node.replace(/\u2060/g, '').replace(/\u00a0/g, ' ')
  if (Array.isArray(node)) return node.map(shownText).join('')
  return shownText(node.children)
}

const show = (content: any) => render(<ReaderBlock content={content} />)

beforeEach(() => {
  jest.mocked(openSheet).mockClear()
  runInAction(() => {
    bibleStore.fontScale = 1
    bibleStore.fontsAreReady = true
  })
})

describe('text', () => {
  it('sets a section with its title, verse numbers and running text', async () => {
    await show({
      type: 'section',
      title: 'The Creation',
      contents: [
        group('paragraph', [
          phrase('In the beginning', startsVerse(1)),
          phrase('God', { trailing: '.' }),
          phrase('And', startsVerse(12)),
        ]),
      ],
    })
    expect(screen.getByText('The Creation')).toBeOnTheScreen()
    expect(shownText()).toBe('The Creation¹ In the beginning God. ¹² And ')
  })

  it('shows a group’s verse number once, before its first words', async () => {
    await show(group('paragraph', [phrase('Blessed'), phrase('is')], startsVerse(3)))
    expect(shownText()).toBe('³ Blessed is ')
  })

  it('leaves out hidden phrases, and spaces where a phrase has none after it', async () => {
    await show(
      group('paragraph', [
        phrase('大卫', { spaceAfter: false }),
        phrase('', { hidden: true }),
        phrase('的子孙', { spaceAfter: false }),
      ])
    )
    expect(shownText()).toBe('大卫的子孙')
  })

  it('puts opening and closing punctuation around the word', async () => {
    await show(group('paragraph', [phrase('Come', { leading: '“', trailing: ',”' })]))
    expect(shownText()).toBe('“Come,” ')
  })

  it('sets the divine name in small capitals', async () => {
    await show(group('paragraph', [phrase('the'), group('divineName', [phrase('Lord')])]))
    expect(shownText()).toBe('the LORD ')
  })

  it('sets emphasis in italics and bold in bold', async () => {
    await show(
      group('paragraph', [group('italic', [phrase('selah')]), group('bold', [phrase('Amen')])])
    )
    expect(screen.getByText('selah')).toHaveStyle({ fontFamily: 'cardo-italic' })
    expect(screen.getByText('Amen')).toHaveStyle({ fontFamily: 'cardo-bold' })
  })

  it('does not ask for the bundled fonts before they have loaded', async () => {
    runInAction(() => (bibleStore.fontsAreReady = false))
    await show(group('paragraph', [group('bold', [phrase('Amen')])]))
    expect(JSON.stringify(screen.toJSON())).not.toContain('cardo')
    expect(shownText()).toBe('Amen ')
  })

  it('grows with the text size setting', async () => {
    runInAction(() => (bibleStore.fontScale = 2))
    await show(group('paragraph', [phrase('In the beginning')]))
    expect(screen.getByText(/In the beginning/)).toHaveStyle({ fontSize: FontSize.MEDIUM * 2 })
  })
})

describe('poetry', () => {
  const LONG = 'Blessed is the man that walketh not in the counsel of the ungodly nor standeth'

  it('keeps every word of a line too long for the screen, in order', async () => {
    await show(group('lineGroup', [group('line', [phrase(LONG, startsVerse(1))])]))
    expect(shownText().replace(/\s+/g, '')).toBe(`¹${LONG}`.replace(/\s+/g, ''))
    // laid out in pieces, so that the overflow can hang
    expect(screen.queryByText(new RegExp(LONG))).toBeNull()
  })

  it('keeps a short line in one piece', async () => {
    await show(group('lineGroup', [group('line', [phrase('Praise ye')])]))
    expect(screen.getByText(/Praise ye/)).toBeOnTheScreen()
  })

  it('shows a psalm’s title before the number of verse 1', async () => {
    await show(
      group('paragraph', [
        group('title', [phrase('A Psalm of David.')], startsVerse(1)),
        group('line', [phrase('The Lord is my shepherd')]),
      ])
    )
    expect(shownText()).toBe('A Psalm of David. ¹ The Lord is my shepherd ')
  })
})

describe('tapping', () => {
  it('opens the definition of a word that has a Strong’s number', async () => {
    await show(group('paragraph', [phrase('In'), phrase('God', { strongs: ['H0430'] })]))
    await fireEvent.press(screen.getByRole('button', { name: 'God' }))
    expect(openSheet).toHaveBeenCalledWith(
      'Strongs',
      expect.objectContaining({ strongs: ['H0430'] })
    )
  })

  it('offers no definition for other words', async () => {
    await show(group('paragraph', [phrase('In'), phrase('the')]))
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('highlights a word while its definition is open, not on touch-down', async () => {
    await show(group('paragraph', [phrase('God', { strongs: ['H0430'] })]))
    const highlight = { backgroundColor: '#C5D8EA' }
    const word = () => screen.getByRole('button', { name: 'God' })
    await fireEvent(word(), 'pressIn')
    expect(word()).not.toHaveStyle(highlight)
    await fireEvent.press(word())
    expect(word()).toHaveStyle(highlight)
    const [, payload] = jest.mocked(openSheet).mock.lastCall!
    await act(() => (payload as { onClose: () => void }).onClose())
    expect(word()).not.toHaveStyle(highlight)
  })

  it('opens footnotes and cross-references from their markers', async () => {
    const notes = [{ key: 'a', content: { type: 'root', contents: [] } }]
    const crossReferences = [{ key: 'x', range: { bookOsisId: 'Gen' } }]
    await show(group('paragraph', [phrase('Jesus', { notes, crossReferences })]))
    await fireEvent.press(screen.getByRole('button', { name: 'Footnote' }))
    expect(openSheet).toHaveBeenLastCalledWith('Footnotes', { notes })
    await fireEvent.press(screen.getByRole('button', { name: 'Related verses' }))
    expect(openSheet).toHaveBeenLastCalledWith('CrossReferences', { crossReferences })
  })
})
