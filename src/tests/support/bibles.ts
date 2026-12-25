/**
 * Small Bibles and a lexicon in the same format as the databases bundled with the app, written by
 * BibleEngine's own importer. They carry the app's version ids, but the text is public domain:
 * the "ESV" here holds a few verses of the King James Version.
 */
import { BibleEngine, IBibleVersion, IDictionaryEntry } from '@bible-engine/core'
import { beMigrationProvider } from '@bible-engine/db-schema'
import { Kysely, Migrator, ParseJSONResultsPlugin, SqliteDialect } from 'kysely'
import { DatabaseSync } from 'node:sqlite'

type Extras = Record<string, unknown>

const word = (content: string, extras: Extras = {}) => ({ type: 'phrase', content, ...extras })
const group = (groupType: string, contents: any[], extras: Extras = {}) => ({
  type: 'group',
  groupType,
  contents,
  ...extras,
})
const paragraph = (...contents: any[]) => group('paragraph', contents)
const section = (title: string, ...contents: any[]) => ({ type: 'section', title, contents })

/** The first phrase of a verse carries its number. */
const verse = (chapter: number, number: number, content: string, extras: Extras = {}) =>
  word(content, {
    ...extras,
    numbering: {
      versionChapterIsStartingInRange: chapter,
      versionVerseIsStarting: number,
      normalizedChapterIsStartingInRange: chapter,
      normalizedVerseIsStarting: number,
      normalizedSubverseIsStarting: 1,
    },
  })

const note = (...contents: any[]) => ({ content: { type: 'root', contents } })

const book = (osisId: string, number: number, title: string, type: 'ot' | 'nt') => ({
  osisId,
  number,
  title,
  type,
  abbreviation: osisId,
})

const GENESIS = {
  book: book('Gen', 1, 'Genesis', 'ot'),
  contents: [
    section(
      'The Creation',
      paragraph(
        verse(1, 1, 'In the beginning'),
        word('God', { strongs: ['H0430'] }),
        word('created', { strongs: ['H1254a'] }),
        word('the heaven and the earth'),
        word('.', { skipSpace: 'before' })
      )
    ),
    section(
      'The Seventh Day',
      paragraph(
        verse(2, 1, 'Thus the heavens and the earth were finished'),
        word('.', { skipSpace: 'before' })
      )
    ),
  ],
}

const PSALMS = {
  book: book('Ps', 19, 'Psalms', 'ot'),
  contents: [
    section(
      'The Way of the Righteous',
      paragraph(
        group('lineGroup', [
          group('line', [verse(1, 1, 'Blessed is the man')], { modifier: 1 }),
          group('indent', [group('line', [word('that walketh not')], { modifier: 2 })]),
        ])
      )
    ),
  ],
}

const MATTHEW = {
  book: book('Matt', 40, 'Matthew', 'nt'),
  contents: [
    section(
      'The Genealogy of Jesus Christ',
      paragraph(
        verse(1, 1, 'The'),
        word('book', { strongs: ['G0976'] }),
        word('of the generation of'),
        word('Jesus', { strongs: ['G2424'], notes: [note(word('Or'), group('emphasis', [word('Joshua')]))] }),
        word('Christ'),
        word('.', { skipSpace: 'before' })
      )
    ),
    section(
      'The Birth of Jesus Christ',
      paragraph(
        verse(1, 2, 'And she shall bring forth a son', {
          crossReferences: [
            {
              key: 'x',
              range: { bookOsisId: 'Gen', versionChapterNum: 1, versionVerseNum: 1 },
            },
          ],
        }),
        word(', and thou shalt call his name JESUS', { notes: [note(word('That is, Saviour'))] }),
        word('.', { skipSpace: 'before' })
      )
    ),
    section(
      'The Visit of the Wise Men',
      paragraph(verse(2, 1, 'There came wise men from the east to Jerusalem.'))
    ),
    section(
      'John the Baptist',
      paragraph(
        verse(3, 1, 'In those days came John the Baptist, saying'),
        // punctuation as the source modules have it: apart from the words, opening and closing mixed
        word(', “', { strongs: [] }),
        word('Repent', { strongs: ['G3340'] }),
        word('.”', { notes: [note(word('Or, Turn back'))] })
      )
    ),
  ],
}

// the Chinese version has no sections or paragraphs, and is written without spaces
const CHINESE_MATTHEW = {
  book: book('Matt', 40, '马太福音', 'nt'),
  contents: [
    verse(1, 1, '亚伯拉罕的后裔'),
    word('，大卫的子孙', { skipSpace: 'before' }),
    word('，耶稣', { skipSpace: 'both' }),
    word('基督', { strongs: ['G5547'] }),
    word('的家谱：'),
  ],
}

const SPANISH_MATTHEW = {
  book: book('Matt', 40, 'Mateo', 'nt'),
  contents: [
    section('', paragraph(verse(1, 1, 'Libro'), word('de la generación de Jesucristo.'))),
  ],
}

const entry = (
  strong: string,
  dictionary: string,
  lemma: string,
  transliteration: string,
  gloss: string,
  content: string
): IDictionaryEntry => ({ strong, dictionary, lemma, transliteration, gloss, content })

const LEXICON = [
  entry('G0976', '@MounceMedDef', 'βίβλος', 'biblos', 'book', 'a written <b>roll</b><br />a volume'),
  entry('G2424', '@MounceMedDef', 'Ἰησοῦς', 'Iēsous', 'Jesus', 'the Lord&apos;s name'),
  entry('G2424', '@es_Definition', 'Ἰησοῦς', 'Iēsous', 'Jesús', 'nombre hebreo'),
  entry('G5547', '@zh_Definition', 'Χριστός', 'Christos', '基督', '受膏者'),
  entry('H0430', '@BdbMedDef', 'אֱלֹהִים', 'ʾĕlōhîm', 'God', 'God, gods'),
]

const version = (
  uid: string,
  title: string,
  language: string,
  extras: Partial<IBibleVersion> = {}
): IBibleVersion => ({
  uid,
  title,
  language,
  chapterVerseSeparator: ':',
  hasStrongs: true,
  dataLocation: 'db',
  ...extras,
})

const BIBLES: Record<string, { version: IBibleVersion; books: any[] }> = {
  'esv_v2.db': {
    version: version('ESV', 'English Standard Version', 'en'),
    books: [GENESIS, PSALMS, MATTHEW],
  },
  'cuvs_v2.db': {
    version: version('和合本 (简)', '和合本 (简体字)', 'zh', { isPlaintext: true }),
    books: [CHINESE_MATTHEW],
  },
  'spaRV1909_v2.db': {
    version: version('RV1909', 'La Santa Biblia Reina-Valera 1909', 'es'),
    books: [SPANISH_MATTHEW],
  },
}

const bindable = (value: any) =>
  typeof value === 'boolean' ? Number(value) : value === undefined ? null : value

/** Kysely's SQLite dialect expects better-sqlite3; this gives Node's SQLite the same shape. */
const asBetterSqlite = (database: DatabaseSync): any => ({
  prepare: (sql: string) => {
    const statement = database.prepare(sql)
    return {
      reader: statement.columns().length > 0,
      all: (values: any[]) => statement.all(...values.map(bindable)).map((row) => ({ ...row })),
      run: (values: any[]) => statement.run(...values.map(bindable)),
    }
  },
  close: () => {},
})

/** Builds the database the app bundles under this filename. */
export async function buildDatabase(filename: string): Promise<DatabaseSync> {
  const database = new DatabaseSync(':memory:')
  const db = new Kysely<any>({
    dialect: new SqliteDialect({ database: asBetterSqlite(database) }),
    plugins: [new ParseJSONResultsPlugin()],
  })
  const { error } = await new Migrator({ db, provider: beMigrationProvider }).migrateToLatest()
  if (error) throw error

  const engine = new BibleEngine(db, {
    dbType: 'sqlite',
    fts: true,
    executeSqlSetOverride: async (statements) => {
      for (const { statement, values } of statements) {
        database.prepare(statement).run(...values.map(bindable))
      }
    },
  })
  if (filename === 'lexicons_v2.db') {
    await engine.addDictionaryEntries(LEXICON)
    return database
  }
  const bible = BIBLES[filename]
  if (!bible) throw new Error(`no test data for ${filename}`)
  const entity = await engine.addVersion(bible.version)
  for (const content of bible.books) {
    // given no `tx` the importer opens a transaction, then waits forever for a second connection
    await engine.addBookWithContent(
      entity,
      { ...content, contentHasNormalizedNumbers: true },
      { tx: db as any }
    )
  }
  await engine.finalizeVersion(entity.id)
  return database
}
