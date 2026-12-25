import type { IBibleReferenceRangeQuery } from '@bible-engine/core'

const STATE_KEY = 'bibleStore:v2'

type Store = (typeof import('../BibleStore'))['default']

/** A store as after starting the app, with whatever the previous session saved. */
async function startStore(saved?: string | object) {
  jest.resetModules()
  const storage = require('@react-native-async-storage/async-storage')
  await storage.clear()
  if (saved) await storage.setItem(STATE_KEY, typeof saved === 'string' ? saved : JSON.stringify(saved))
  const store: Store = require('../BibleStore').default
  await store.initialize()
  const savedState = async () => JSON.parse((await storage.getItem(STATE_KEY)) || '{}')
  return { store, savedState, SQLite: require('expo-sqlite') }
}

const chapter = (bookOsisId: string, versionChapterNum: number): IBibleReferenceRangeQuery => ({
  versionUid: 'ESV',
  bookOsisId,
  versionChapterNum,
})

const sectionTitles = (store: Store) => store.chapterContent.map((section) => section.title)

/** Every phrase of the current chapter, in reading order. */
function phrases(store: Store) {
  const found: any[] = []
  const visit = (items: any[]) =>
    items.forEach((item) => (item.contents ? visit(item.contents) : found.push(item)))
  visit(store.chapterContent)
  return found
}

afterEach(() => jest.restoreAllMocks())

describe('starting up', () => {
  it('opens Matthew 1 in the ESV the first time', async () => {
    const { store } = await startStore()
    expect(store.versionUidToDisplay).toBe('ESV')
    expect(store.currentBookAndChapter).toBe('Matthew 1')
    expect(store.fontsAreReady).toBe(true)
    expect(sectionTitles(store)[0]).toBe('The Genealogy of Jesus Christ')
  })

  it('returns to where the reader left off', async () => {
    const { store } = await startStore({
      bookOsisId: 'Gen',
      versionChapterNum: 2,
      versionUid: 'ESV',
      fontScale: 1.5,
      theme: 'dark',
    })
    expect(store.currentBookAndChapter).toBe('Genesis 2')
    expect(store.fontScale).toBe(1.5)
    expect(store.isDarkTheme).toBe(true)
  })

  it('falls back to the default version when the saved one is no longer bundled', async () => {
    const { store } = await startStore({ versionUid: 'KJV', bookOsisId: 'Gen' })
    expect(store.versionUid).toBe('ESV')
    expect(store.currentBookAndChapter).toBe('Genesis 1')
  })

  it('starts fresh when the saved state is unreadable', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation()
    const { store } = await startStore('{not json')
    expect(store.currentBookAndChapter).toBe('Matthew 1')
    expect(warn).toHaveBeenCalled()
  })

  it('deletes the databases left behind by version 3.0', async () => {
    const { SQLite } = await startStore()
    expect(SQLite.deleteDatabaseAsync.mock.calls.flat()).toEqual([
      'esv_v1.db',
      'cuvs_v1.db',
      'spaRV1909_v1.db',
      'lexicons_v1.db',
    ])
  })
})

it('saves the reading position and settings as they change', async () => {
  const { store, savedState } = await startStore()
  await store.updateCurrentBibleReference(chapter('Gen', 2))
  store.increaseFontSize()
  store.setTheme('light' as any)
  expect(await savedState()).toEqual({
    bookOsisId: 'Gen',
    versionChapterNum: 2,
    versionUid: 'ESV',
    fontScale: 1.1,
    theme: 'light',
  })
})

describe('moving between chapters', () => {
  it('goes forwards and back', async () => {
    const { store } = await startStore()
    store.goToNextChapter()
    await jest.advanceTimersByTimeAsync(0)
    expect(store.currentBookAndChapter).toBe('Matthew 2')
    expect(sectionTitles(store)).toEqual(['The Visit of the Wise Men'])
    store.goToPreviousChapter()
    await jest.advanceTimersByTimeAsync(0)
    expect(store.currentBookAndChapter).toBe('Matthew 1')
  })

  it('stays put before the first chapter', async () => {
    const { store } = await startStore()
    expect(store.previousRange).toBeUndefined()
    store.goToPreviousChapter()
    expect(store.currentBookAndChapter).toBe('Matthew 1')
    expect(store.chapterSections).not.toHaveLength(0)
  })

  it('ignores a second tap while the next chapter is loading', async () => {
    const { store } = await startStore()
    store.goToNextChapter()
    store.goToNextChapter()
    await jest.advanceTimersByTimeAsync(0)
    expect(store.currentBookAndChapter).toBe('Matthew 2')
  })

  it('shows the chapter asked for last, even if an earlier one finishes loading later', async () => {
    const { store } = await startStore()
    const engine = (store as any).bibleEngine
    const read = engine.getFullDataForReferenceRange.bind(engine)
    let finishGenesis!: () => void
    const genesisMayFinish = new Promise<void>((resolve) => (finishGenesis = resolve))
    jest.spyOn(engine, 'getFullDataForReferenceRange').mockImplementation(async (range: any, strip) => {
      if (range.bookOsisId === 'Gen') await genesisMayFinish
      return read(range, strip)
    })

    const genesis = store.updateCurrentBibleReference(chapter('Gen', 1))
    await store.updateCurrentBibleReference(chapter('Matt', 3))
    finishGenesis()
    await genesis

    expect(store.currentBookAndChapter).toBe('Matthew 3')
    expect(sectionTitles(store)).toEqual(['John the Baptist'])
  })

  it('reads the neighbouring chapters ahead, so moving to them needs no new read', async () => {
    const { store } = await startStore()
    await store.updateCurrentBibleReference(chapter('Matt', 2))
    await jest.advanceTimersByTimeAsync(1000)
    const read = jest.spyOn((store as any).bibleEngine, 'getFullDataForReferenceRange')
    await store.updateCurrentBibleReference(chapter('Matt', 3))
    await store.updateCurrentBibleReference(chapter('Matt', 1))
    expect(sectionTitles(store)).toHaveLength(2)
    expect(read).not.toHaveBeenCalled()
  })

  it('reads a chapter again after a failed attempt', async () => {
    const { store } = await startStore()
    jest
      .spyOn((store as any).bibleEngine, 'getFullDataForReferenceRange')
      .mockRejectedValueOnce(new Error('read failed'))
    await expect(store.updateCurrentBibleReference(chapter('Gen', 1))).rejects.toThrow('read failed')
    await store.updateCurrentBibleReference(chapter('Gen', 1))
    expect(sectionTitles(store)).toEqual(['The Creation'])
  })
})

it('shows a chapter one section at a time', async () => {
  const { store } = await startStore()
  expect(store.chapterSections).toHaveLength(1)
  expect(store.notAllSectionsAreLoaded).toBe(true)
  store.loadAnotherSection()
  expect(store.chapterSections).toHaveLength(2)
  expect(store.notAllSectionsAreLoaded).toBe(false)
  store.loadAnotherSection()
  expect(store.chapterSections).toHaveLength(2)
})

describe('changing version', () => {
  it('keeps the book and chapter', async () => {
    const { store } = await startStore()
    await store.changeCurrentBibleVersion(store.getCurrentModule('RV1909'))
    expect(store.currentBookAndChapter).toBe('Mateo 1')
    expect(phrases(store)[0].content).toContain('Libro')
  })

  it('goes to Matthew when the new version lacks the book', async () => {
    const { store } = await startStore({ bookOsisId: 'Gen' })
    await store.changeCurrentBibleVersion(store.getCurrentModule('和合本 (简)'))
    expect(store.currentBookAndChapter).toBe('马太福音 1')
  })

  it('refuses a version the app does not have', async () => {
    const { store } = await startStore()
    expect(() => store.getCurrentModule('KJV')).toThrow('KJV')
  })
})

describe('preparing a chapter for the reader', () => {
  it('letters the footnotes in reading order', async () => {
    const { store } = await startStore()
    const notes = phrases(store).flatMap((phrase) => phrase.notes || [])
    expect(notes.map((note) => note.key)).toEqual(['a', 'b'])
  })

  it('moves punctuation onto the word it follows', async () => {
    const { store } = await startStore()
    expect(phrases(store)).toContainEqual(
      expect.objectContaining({ content: 'And she shall bring forth a son', trailing: ',' })
    )
  })

  it('keeps quotation marks, and a footnote on a full stop, with their word', async () => {
    const { store } = await startStore({ versionChapterNum: 3 })
    const [before, repent] = phrases(store).filter((phrase) => !phrase.hidden)
    expect(before).toMatchObject({ content: expect.stringMatching(/saying$/), trailing: ',' })
    expect(repent).toMatchObject({ leading: '“', content: 'Repent', trailing: '.”' })
    expect(repent.notes).toHaveLength(1)
  })

  it('wraps a chapter without sections, as in the Chinese version, in one', async () => {
    const { store } = await startStore({ versionUid: '和合本 (简)' })
    expect(store.chapterContent).toHaveLength(1)
    expect(store.chapterContent[0].type).toBe('section')
  })

  it('puts no spaces between Chinese words', async () => {
    const { store } = await startStore({ versionUid: '和合本 (简)' })
    expect(phrases(store).map((phrase) => phrase.spaceAfter)).toEqual([false, false, false])
  })
})

describe('search', () => {
  it('finds verses by the start of words, in any case', async () => {
    const { store } = await startStore()
    const results = await store.search('WIS me')
    expect(results).toEqual([
      expect.objectContaining({ versionBook: 40, versionChapter: 2, versionVerse: 1 }),
    ])
  })

  const places = async (store: { search: (query: string) => Promise<any[]> }, query: string) =>
    (await store.search(query)).map((r) => `${r.versionBook}:${r.versionChapter}:${r.versionVerse}`)

  it('reads AND in capitals as needing both words', async () => {
    const { store } = await startStore()
    expect(await places(store, 'wise AND men')).toEqual(['40:2:1'])
    // "and" as a word would leave this verse out
    expect(await places(store, 'wise and')).toEqual([])
  })

  it('reads OR as needing either word, in the order of the Bible and without repeats', async () => {
    const { store } = await startStore()
    expect(await places(store, 'wise OR beginning OR men')).toEqual(['1:1:1', '40:2:1'])
  })

  it('reads NOT as leaving out verses with the word', async () => {
    const { store } = await startStore()
    // Genesis 2:1 goes too: it says "heavens", and words match by their start
    expect(await places(store, 'the NOT heaven NOT wise')).toEqual(['19:1:1', '40:1:1', '40:3:1'])
    expect(await places(store, 'the NOT "wise men" OR beginning')).toContain('1:1:1')
    expect(await places(store, 'the NOT "wise men"')).not.toContain('40:2:1')
  })

  it('ignores an operator that has no word yet, while the query is being typed', async () => {
    const { store } = await startStore()
    for (const query of ['wise AND', 'wise OR', 'wise NOT', 'AND wise', 'OR wise']) {
      expect(await places(store, query)).toEqual(['40:2:1'])
    }
    for (const query of ['AND', 'OR', 'NOT', 'NOT wise']) {
      expect(await places(store, query)).toEqual([])
    }
  })

  it('treats quoted or lowercase operators as ordinary words', async () => {
    const { store } = await startStore()
    expect(await places(store, '"NOT"')).toEqual(await places(store, 'not'))
    expect(await places(store, '"NOT"')).toContain('19:1:1')
  })

  it('returns results in the order of the Bible', async () => {
    const { store } = await startStore()
    const results = await store.search('the')
    const places = results.map((r) => [r.versionBook, r.versionChapter, r.versionVerse])
    expect(places).toEqual([
      [1, 1, 1],
      [1, 2, 1],
      [19, 1, 1],
      [40, 1, 1],
      [40, 2, 1],
      [40, 3, 1],
    ])
  })

  it('finds nothing for a blank query or an unknown word', async () => {
    const { store } = await startStore()
    expect(await store.search('   ')).toEqual([])
    expect(await store.search('smartphone')).toEqual([])
  })
})

describe('looking up Strong’s numbers', () => {
  it('finds Greek and Hebrew entries', async () => {
    const { store } = await startStore()
    expect((await store.lookupStrongs(['G0976']))[0]).toMatchObject({ lemma: 'βίβλος', gloss: 'book' })
    expect((await store.lookupStrongs(['H0430']))[0]).toMatchObject({ gloss: 'God' })
  })

  it('pads short numbers and skips tags that are not Strong’s numbers', async () => {
    const { store } = await startStore()
    const entries = await store.lookupStrongs(['LR:βίβλος', 'G976'])
    expect(entries.map((entry) => entry?.strong)).toEqual(['G0976'])
    expect(await store.lookupStrongs(['LR:βίβλος'])).toEqual([])
  })

  it('gives null for a number no lexicon has', async () => {
    const { store } = await startStore()
    expect(await store.lookupStrongs(['G0976', 'G9999'])).toEqual([expect.anything(), null])
  })

  it('puts the Spanish definition before the English one in the Spanish version', async () => {
    const { store } = await startStore({ versionUid: 'RV1909' })
    const [entry] = await store.lookupStrongs(['G2424'])
    expect(entry?.gloss).toBe('Jesús')
    expect(entry?.content).toBe('nombre hebreo<br/><br/>the Lord&apos;s name')
  })
})

describe('cross-references', () => {
  const genesis = { key: 'x', range: { bookOsisId: 'Gen', versionChapterNum: 1, versionVerseNum: 1 } }

  it('reads the text of each verse', async () => {
    const { store } = await startStore()
    const [reference] = phrases(store).flatMap((phrase) => phrase.crossReferences || [])
    expect(reference.label).toBe('Gen 1:1')
    expect(await store.getVerseContents([reference])).toEqual([
      'In the beginning God created the heaven and the earth.',
    ])
  })

  it('gives blanks rather than failing when the verses cannot be read', async () => {
    const { store } = await startStore()
    jest.spyOn((store as any).bibleEngine, 'getPhrases').mockRejectedValue(new Error('read failed'))
    expect(await store.getVerseContents([genesis, genesis])).toEqual(['', ''])
  })
})

describe('text size', () => {
  it('scales font sizes and leaves other styles alone', async () => {
    const { store } = await startStore({ fontScale: 2 })
    expect(store.scaledFontSize({ fontSize: 10, color: 'red' })).toEqual({ fontSize: 20, color: 'red' })
  })

  it('stops at a largest and a smallest size', async () => {
    const { store } = await startStore()
    for (let i = 0; i < 50; i++) store.increaseFontSize()
    const largest = store.fontScale
    expect(largest).toBeLessThan(2.5)
    store.increaseFontSize()
    expect(store.fontScale).toBe(largest)
    for (let i = 0; i < 50; i++) store.decreaseFontSize()
    expect(store.fontScale).toBeGreaterThan(0.3)
    expect(store.fontScale).toBeLessThan(0.6)
  })
})

describe('theme', () => {
  it('follows the phone on Auto, and only then', async () => {
    const { store } = await startStore()
    const { Appearance } = require('react-native')
    const system = jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark')
    store.setTheme('auto' as any)
    expect(store.isDarkTheme).toBe(true)
    store.setTheme('light' as any)
    expect(store.isDarkTheme).toBe(false)
    system.mockReturnValue('light')
    store.setTheme('dark' as any)
    expect(store.isDarkTheme).toBe(true)
  })
})

describe('joinPhrases', () => {
  const { joinPhrases } = require('../BibleStore')

  it('separates phrases with spaces except where they say not to', () => {
    expect(
      joinPhrases([
        { content: 'He said' },
        { content: ',', skipSpace: 'before' },
        { content: '“', skipSpace: 'after' },
        { content: 'Come' },
        { content: '”', skipSpace: 'before' },
      ])
    ).toBe('He said, “Come”')
  })
})
