import {
  BOOK_DATA,
  BibleEngine,
  IBibleBookEntity,
  IBibleCrossReference,
  IBibleReferenceRange,
  IBibleReferenceRangeQuery,
  IBibleSearchResult,
  IDictionaryEntry,
} from '@bible-engine/core'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SQLite from 'expo-sqlite'
import { action, makeObservable, observable, reaction, runInAction, toJS } from 'mobx'
import { Appearance } from 'react-native'

import { BibleModule, BIBLE_MODULES, LEGACY_DATABASE_FILES, LEXICON_MODULE, Theme } from './Constants'
import { getBibleEngine } from './Database'
import Fonts from './Fonts'
import StrongsDefinition from './models/StrongsDefinition'
import StrongsNumber from './models/StrongsNumber'
import { parseSearchQuery, SearchClause } from './searchQuery'

const PERSISTED_STATE_KEY = 'bibleStore:v2'

/** The parts of the store that survive an app restart. */
const PERSISTED_KEYS = [
  'bookOsisId',
  'versionChapterNum',
  'versionUid',
  'fontScale',
  'theme',
] as const

const CHAPTER_CACHE_SIZE = 6
const PREFETCH_DELAY_MS = 300
const SEARCH_RESULT_LIMIT = 100
// more than any Bible has
const ALL_VERSES = 50000

const verseKey = (result: IBibleSearchResult) =>
  `${result.versionBook}:${result.versionChapter}:${result.versionVerse}`

interface PreparedChapter {
  chapterContent: any[]
  nextRange?: IBibleReferenceRange
  previousRange?: IBibleReferenceRange
}

class BibleStore {
  DEFAULT_BOOK = 'Matt'
  DEFAULT_CHAPTER = 1
  DEFAULT_VERSION = BIBLE_MODULES[0].uid
  DEFAULT_THEME = Theme.AUTO

  // persisted
  bookOsisId = this.DEFAULT_BOOK
  versionChapterNum = this.DEFAULT_CHAPTER
  versionUid = this.DEFAULT_VERSION
  fontScale = 1
  theme: Theme = this.DEFAULT_THEME

  // session state
  chapterContent: any[] = []
  chapterSections: any[] = []
  books: IBibleBookEntity[] = []
  nextRange?: IBibleReferenceRangeQuery = undefined
  previousRange?: IBibleReferenceRangeQuery = undefined
  isDarkTheme = Appearance.getColorScheme() === 'dark'
  loading = false
  fontsAreReady = false
  cacheIsRestored = false

  private bibleEngine?: BibleEngine
  // prepared chapters by version/book/chapter, so moving to a neighbouring chapter skips the read
  private chapterCache = new Map<string, Promise<PreparedChapter>>()
  private latestChapterRequest = 0
  private lexiconEngine?: BibleEngine

  constructor() {
    makeObservable(this, {
      bookOsisId: observable,
      versionChapterNum: observable,
      versionUid: observable,
      fontScale: observable,
      theme: observable,
      chapterContent: observable.ref,
      // always replaced, never mutated, and the phrases inside need no per-object tracking
      chapterSections: observable.ref,
      books: observable.ref,
      nextRange: observable.ref,
      previousRange: observable.ref,
      isDarkTheme: observable,
      loading: observable,
      fontsAreReady: observable,
      cacheIsRestored: observable,
      setTheme: action,
      setIsDarkTheme: action,
      increaseFontSize: action,
      decreaseFontSize: action,
      loadAnotherSection: action,
    })
  }

  async initialize() {
    await Promise.all([
      Fonts.load().then(() => runInAction(() => (this.fontsAreReady = true))),
      this.restorePersistedState(),
    ])
    this.setIsDarkTheme()
    Appearance.addChangeListener(() => this.setIsDarkTheme())
    runInAction(() => (this.cacheIsRestored = true))
    this.persistStateOnChange()
    this.deleteLegacyDatabases()

    await this.changeCurrentBibleVersion(this.getCurrentModule(this.versionUid))
  }

  private async restorePersistedState() {
    try {
      const saved = JSON.parse((await AsyncStorage.getItem(PERSISTED_STATE_KEY)) || '{}')
      runInAction(() => {
        for (const key of PERSISTED_KEYS) {
          if (saved[key] !== undefined) (this as any)[key] = saved[key]
        }
        // a version removed from the app falls back to the default
        if (!BIBLE_MODULES.some((module) => module.uid === this.versionUid)) {
          this.versionUid = this.DEFAULT_VERSION
        }
      })
    } catch (error) {
      console.warn('could not restore saved state', error)
    }
  }

  private persistStateOnChange() {
    reaction(
      () => PERSISTED_KEYS.map((key) => toJS((this as any)[key])),
      (values) => {
        const state = Object.fromEntries(PERSISTED_KEYS.map((key, index) => [key, values[index]]))
        AsyncStorage.setItem(PERSISTED_STATE_KEY, JSON.stringify(state))
      }
    )
  }

  /** Version 3.0 shipped TypeORM databases under these names; they are no longer read. */
  private async deleteLegacyDatabases() {
    for (const filename of LEGACY_DATABASE_FILES) {
      await SQLite.deleteDatabaseAsync(filename).catch(() => {})
    }
  }

  getCurrentModule(uid: string): BibleModule {
    const module = BIBLE_MODULES.find((module) => module.uid === uid)
    if (module) return module
    throw new Error(`no module found matching uid: ${uid}`)
  }

  changeCurrentBibleVersion = async (module: BibleModule) => {
    // show the skeleton loader while a database may be copied out of the app bundle
    runInAction(() => {
      this.chapterSections = []
      this.versionUid = module.uid
    })
    this.chapterCache.clear()
    const [bibleEngine, lexiconEngine] = await Promise.all([
      getBibleEngine(module.database),
      getBibleEngine(LEXICON_MODULE.database),
    ])
    this.bibleEngine = bibleEngine
    this.lexiconEngine = lexiconEngine
    const books = await bibleEngine.getBooksForVersionUid(module.uid)
    runInAction(() => (this.books = books))
    // the saved book may not exist in this version (e.g. an apocryphal book)
    // (or one testament only, so the default book may not be there either)
    const hasBook = (osisId: string) => books.some((book) => book.osisId === osisId)
    const keepsBook = hasBook(this.bookOsisId)
    const bookOsisId = keepsBook
      ? this.bookOsisId
      : hasBook(this.DEFAULT_BOOK)
        ? this.DEFAULT_BOOK
        : books[0].osisId
    await this.updateCurrentBibleReference({
      versionUid: module.uid,
      bookOsisId,
      versionChapterNum: keepsBook ? this.versionChapterNum : this.DEFAULT_CHAPTER,
    })
  }

  getDictionaryEntry = async (strongsNum: string, dictionary: string) => {
    if (!this.lexiconEngine) return undefined
    const entries = await this.lexiconEngine.getDictionaryEntries(strongsNum, dictionary)
    return entries?.[0]
  }

  /**
   * One merged entry per looked-up Strong's number, from the lexicons configured for the current
   * version; `null` where none of them has the number. Tags that aren't Strong's numbers (the
   * KJV also carries lemma tags like "LR:γαρ") are skipped.
   */
  lookupStrongs = async (strongs: string[]): Promise<(IDictionaryEntry | null)[]> => {
    const numbers = strongs.filter(isStrongsNumber).map((strong) => new StrongsNumber(strong).id)
    if (!numbers.length) return []
    const module = this.getCurrentModule(this.versionUid)
    const dictionaries = numbers[0][0] === 'H' ? module.hebrewLexicons : module.greekLexicons
    return Promise.all(
      numbers.map(async (number) => {
        const entries = await Promise.all(
          dictionaries.map((dictionary) => this.getDictionaryEntry(number, dictionary))
        )
        return StrongsDefinition.merge(entries.filter((entry): entry is IDictionaryEntry => !!entry))
      })
    )
  }

  search = async (query: string): Promise<IBibleSearchResult[]> => {
    if (!this.bibleEngine) return []
    const clauses = parseSearchQuery(query)
    const matches = await Promise.all(clauses.map((clause) => this.searchClause(clause)))
    if (matches.length < 2) return matches[0]?.slice(0, SEARCH_RESULT_LIMIT) ?? []

    const verses = new Map(matches.flat().map((result) => [verseKey(result), result]))
    return [...verses.values()]
      .sort(
        (a, b) =>
          a.versionBook - b.versionBook ||
          a.versionChapter - b.versionChapter ||
          a.versionVerse - b.versionVerse
      )
      .slice(0, SEARCH_RESULT_LIMIT)
  }

  private async searchClause({ required, excluded }: SearchClause) {
    // verses can only be taken away from the complete list of matches, not from its first page
    const count = excluded.length ? ALL_VERSES : SEARCH_RESULT_LIMIT
    const find = (query: string) =>
      this.bibleEngine!.search({
        versionUid: this.versionUid,
        query,
        pagination: { page: 1, count },
      })
    const [results, ...unwanted] = await Promise.all(
      [required, ...excluded.map((word) => `${required} ${word}`)].map(find)
    )
    const unwantedVerses = new Set(unwanted.flat().map(verseKey))
    return results.filter((result) => !unwantedVerses.has(verseKey(result)))
  }

  updateCurrentBibleReference = async (range: IBibleReferenceRangeQuery) => {
    if (!this.bibleEngine) return
    const rangeQuery = {
      versionChapterNum: range.normalizedChapterNum,
      ...range,
      versionUid: this.versionUid,
    }
    runInAction(() => {
      this.versionChapterNum = rangeQuery.versionChapterNum || this.DEFAULT_CHAPTER
      this.bookOsisId = rangeQuery.bookOsisId
      this.chapterContent = []
      this.chapterSections = []
    })

    const request = ++this.latestChapterRequest
    const { chapterContent, nextRange, previousRange } = await this.loadChapter(rangeQuery)
    // the reader moved on while this chapter was loading
    if (request !== this.latestChapterRequest) return

    runInAction(() => {
      this.nextRange = nextRange as IBibleReferenceRangeQuery | undefined
      this.previousRange = previousRange as IBibleReferenceRangeQuery | undefined
      this.chapterContent = chapterContent
      this.chapterSections = chapterContent.slice(0, 1)
    })

    this.prefetchNeighbouringChapters(nextRange, previousRange)
  }

  /** The chapter ready to render, from the cache when it has been read before. */
  private loadChapter(rangeQuery: IBibleReferenceRangeQuery): Promise<PreparedChapter> {
    const key = [
      this.versionUid,
      rangeQuery.bookOsisId,
      rangeQuery.versionChapterNum ?? rangeQuery.normalizedChapterNum,
    ].join('|')
    const cached = this.chapterCache.get(key)
    if (cached) {
      // refresh its place so the least recently used chapter is the one dropped
      this.chapterCache.delete(key)
      this.chapterCache.set(key, cached)
      return cached
    }
    const bibleEngine = this.bibleEngine!
    const versionUid = this.versionUid
    const prepared = (async () => {
      const chapter = await bibleEngine.getFullDataForReferenceRange(rangeQuery, true)

      let chapterContent: any = chapter.content.contents
      const { nextRange, previousRange } = chapter.contextRanges.normalizedChapter

      if (chapterContent?.[0] && typeof chapterContent[0].content === 'string') {
        // a chapter without sections or paragraphs (e.g. CUV) arrives as bare phrases
        chapterContent = [{ title: '', type: 'section', contents: chapterContent }]
      }
      letterFootnotes(chapterContent)
      prepareWordSpacing(chapterContent, this.getCurrentModule(versionUid))
      return { chapterContent, nextRange, previousRange }
    })()
    // a failed read must not stay cached
    prepared.catch(() => this.chapterCache.delete(key))
    this.chapterCache.set(key, prepared)
    while (this.chapterCache.size > CHAPTER_CACHE_SIZE) {
      this.chapterCache.delete(this.chapterCache.keys().next().value!)
    }
    return prepared
  }

  /** Reads the chapters either side of the current one once the current one is on screen. */
  private prefetchNeighbouringChapters(...ranges: (IBibleReferenceRange | undefined)[]) {
    const versionUid = this.versionUid
    // after the first paint, so the reads don't compete with rendering the chapter
    setTimeout(() => {
      if (versionUid !== this.versionUid) return
      for (const range of ranges) {
        if (!range) continue
        this.loadChapter({
          versionChapterNum: range.normalizedChapterNum,
          ...range,
          versionUid,
        } as IBibleReferenceRangeQuery).catch(() => {})
      }
    }, PREFETCH_DELAY_MS)
  }

  get notAllSectionsAreLoaded() {
    return this.chapterSections.length < this.chapterContent.length
  }

  loadAnotherSection = () => {
    if (this.notAllSectionsAreLoaded) {
      // assign a new array (not push) so HomeScreen's observe() sees the change and re-renders;
      // otherwise a chapter whose first sections don't fill the screen never loads more
      this.chapterSections = this.chapterContent.slice(0, this.chapterSections.length + 1)
    }
  }

  getVerseContents = async (refs: IBibleCrossReference[]) => {
    try {
      const verses = await Promise.all(refs.map((ref) => this.bibleEngine!.getPhrases(ref.range as any)))
      return verses.map(joinPhrases)
    } catch (e) {
      return refs.map(() => '')
    }
  }

  goToPreviousChapter = () => {
    if (this.chapterSections.length === 0 || !this.previousRange) return
    this.updateCurrentBibleReference(this.previousRange)
  }

  goToNextChapter = () => {
    if (this.chapterSections.length === 0 || !this.nextRange) return
    this.updateCurrentBibleReference(this.nextRange)
  }

  setTheme = (theme: Theme) => {
    this.theme = theme
    this.setIsDarkTheme()
  }

  setIsDarkTheme = () => {
    this.isDarkTheme =
      this.theme === Theme.AUTO
        ? Appearance.getColorScheme() === 'dark'
        : this.theme === Theme.DARK
  }

  increaseFontSize = () => {
    const LARGEST_FONT_SCALE = 2.2
    if (this.fontScale > LARGEST_FONT_SCALE) return
    this.fontScale += 0.1
  }

  decreaseFontSize = () => {
    const SMALLEST_FONT_SCALE = 0.5
    if (this.fontScale < SMALLEST_FONT_SCALE) return
    this.fontScale -= 0.1
  }

  scaledFontSize = (style: any) => ({
    ...style,
    fontSize: style.fontSize ? style.fontSize * this.fontScale : undefined,
  })

  get currentBookAndChapter() {
    if (!this.bookOsisId || !(BOOK_DATA as any)[this.bookOsisId] || !this.cacheIsRestored) return ''
    const title = this.books.find((book) => book.osisId === this.bookOsisId)?.title || ''
    return `${title} ${this.versionChapterNum}`
  }

  get isRightToLeft() {
    return !!BIBLE_MODULES.find((module) => module.uid === this.versionUid)?.rightToLeft
  }

  get versionUidToDisplay() {
    if (this.cacheIsRestored === false) return undefined
    return this.versionUid
  }

}

/**
 * Joins phrases into running text. Phrases are separated by a space unless either side says
 * otherwise: punctuation carries `skipSpace: 'before'`, opening quotes `'after'`.
 */
export function joinPhrases(phrases: { content: string; skipSpace?: string | null }[]) {
  let text = ''
  let noSpaceNext = true
  for (const phrase of phrases) {
    const skip = phrase.skipSpace
    if (!noSpaceNext && skip !== 'before' && skip !== 'both') text += ' '
    text += phrase.content
    noSpaceNext = skip === 'after' || skip === 'both'
  }
  return text
}

// Punctuation that closes onto the word before it, and that opens onto the word after it
// (including full-width Chinese marks and the Greek raised dot and question mark). The flags in the data aren't reliable for phrases that mix
// both, such as ", “", so the text itself decides.
const CLOSING = '.,;:!?)\\]}”’»…—，。、；：！？）」』》〉\u00b7\u0387\u037e'
const OPENING = '“‘«(\\[{（「『《〈'
const LEADING_CLOSING = new RegExp(`^\\s*([${CLOSING}]+)\\s*`)
const TRAILING_OPENING = new RegExp(`\\s*([${OPENING}]+)\\s*$`)

const isPhrase = (item: any) => item.type === 'phrase' || (!item.type && typeof item.content === 'string')
/** a phrase that marks something besides its text, so it can't simply disappear when emptied */
const isAnchored = (phrase: any) =>
  !!(phrase.strongs || phrase.notes?.length || phrase.crossReferences?.length || phrase.numbering)

/**
 * Prepares a chapter's phrases for the reader, in reading order:
 * - closing punctuation at the start of a phrase moves to the previous phrase (`trailing`), and
 *   opening punctuation at its end moves to the next (`leading`), so punctuation stays on the
 *   word it belongs to: never alone at the start of a line, never with a space before it;
 * - `spaceAfter` says whether a gap follows the phrase: not when the version is written without
 *   word spacing (Chinese), nor when a dash joins two words, nor inside a written word whose parts
 *   are separate phrases (Hebrew).
 * A phrase left with no text and nothing else to show is marked `hidden`.
 */
function prepareWordSpacing(contents: any[], { wordSpacing, joinsWords }: BibleModule) {
  const phrases: any[] = []
  const collect = (items: any[]) => {
    for (const item of items || []) {
      if (isPhrase(item)) phrases.push(item)
      else collect(item.contents)
    }
  }
  collect(contents)

  let previous: any
  phrases.forEach((phrase, index) => {
    const leadingClose = phrase.content.match(LEADING_CLOSING)
    // a verse number belongs before everything in its verse, so it keeps its punctuation
    if (leadingClose && previous && !phrase.numbering) {
      previous.trailing = (previous.trailing || '') + leadingClose[1]
      phrase.content = phrase.content.slice(leadingClose[0].length)
    }
    const next = phrases[index + 1]
    const trailingOpen = phrase.content.match(TRAILING_OPENING)
    if (trailingOpen && next && !next.numbering) {
      next.leading = trailingOpen[1] + (next.leading || '')
      phrase.content = phrase.content.slice(0, phrase.content.length - trailingOpen[0].length)
    }
    // Notes on punctuation that moved (the KJV puts footnotes on the full stop) go with it,
    // so the marker stays after the punctuation instead of wrapping on its own.
    if (
      !phrase.content &&
      !phrase.leading &&
      previous &&
      phrase.notes?.length &&
      !phrase.strongs &&
      !phrase.crossReferences?.length &&
      !phrase.numbering
    ) {
      previous.notes = [...(previous.notes || []), ...phrase.notes]
      phrase.notes = []
    }
    phrase.hidden = !phrase.content && !phrase.leading && !isAnchored(phrase)
    if (!phrase.hidden) previous = phrase
  })

  const visible = phrases.filter((phrase) => !phrase.hidden)
  visible.forEach((phrase) => {
    const text = `${phrase.leading || ''}${phrase.content}${phrase.trailing || ''}`
    const joined = joinsWords && (phrase.skipSpace === 'after' || phrase.skipSpace === 'both')
    phrase.spaceAfter = wordSpacing !== false && !joined && !/[—–-]$/.test(text)
  })
}

/** a, b, … z, aa, ab, … */
function footnoteLetter(index: number): string {
  const letter = String.fromCharCode(97 + (index % 26))
  return index < 26 ? letter : footnoteLetter(Math.floor(index / 26) - 1) + letter
}

/**
 * Gives keyless notes (SWORD modules such as the KJV carry none) letters in reading order,
 * restarting each chapter, like a printed Bible. Notes that already have a key keep it.
 */
function letterFootnotes(contents: any[]) {
  let next = 0
  const visit = (items: any[]) => {
    for (const item of items || []) {
      for (const note of item.notes || []) {
        if (!note.key) note.key = footnoteLetter(next++)
      }
      if (item.contents) visit(item.contents)
    }
  }
  visit(contents)
}

export function isStrongsNumber(strong: string) {
  return /^[GH]\d/i.test(strong)
}

export default new BibleStore()
