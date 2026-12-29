import normalizeText from './normalizeText'
import { BundledDatabase } from './Database'

export const Flags = {
  DEBUG: false,
  USE_CACHE: true,
  REMOTE_ENABLED: true,
}

export const Settings = {
  CROSS_REFERENCES_ENABLED: true,
  FOOTNOTES_ENABLED: true,
}

export enum Theme {
  AUTO = "auto",
  DARK = "dark",
  LIGHT = "light",
}

export enum Margin {
  EXTRA_SMALL = normalizeText(5),
  SMALL = normalizeText(10),
  MEDIUM = normalizeText(15),
  LARGE = normalizeText(20),
  EXTRA_LARGE = normalizeText(30),
}

export enum FontSize {
  EXTRA_SMALL = normalizeText(13),
  SMALL = normalizeText(15),
  MEDIUM = normalizeText(18),
  LARGE = normalizeText(20),
  EXTRA_LARGE = normalizeText(30),
}

export enum Color {
  TYNDALE_BLUE = '#38748C',
  WHITE = 'white',
}

export enum FontFamily {
  OPEN_SANS_BOLD = 'open-sans-bold',
  OPEN_SANS_SEMIBOLD = 'open-sans-semibold',
  OPEN_SANS = 'open-sans',
  OPEN_SANS_LIGHT = 'open-sans-light',
  CARDO_BOLD = 'cardo-bold',
  CARDO_ITALIC = 'cardo-italic',
  CARDO = 'cardo',
}

export enum AsyncStorageKey {
  HAS_LAUNCHED = 'hasLaunched',
}

export function getDebugStyles() {
  if (Flags.DEBUG) {
    return {
      borderColor: randomColor(),
      borderWidth: 1,
    }
  }
  return {}
}

export const NAV_BAR_HEIGHT = 49

export interface BibleModule {
  uid: string
  title: string
  database: BundledDatabase
  hebrewLexicons: string[]
  greekLexicons: string[]
  /** false for scripts written without spaces between words, such as Chinese */
  wordSpacing?: boolean
  /** words are written from right to left, as in Hebrew */
  rightToLeft?: boolean
  /** parts of one written word are separate phrases (Hebrew prefixes), marked by `skipSpace` */
  joinsWords?: boolean
}

export interface LexiconModule {
  database: BundledDatabase
}

// Databases are built with BibleEngine's `importers/scripts/buildMobileDatabases.mts` and
// copied into `assets/`. Bump the filename suffix whenever a bundled file changes.
export const BIBLE_MODULES: BibleModule[] = [
  {
    // Built from STEP's ESV_th module. The ESV is licensed to STEPBible and version 3.0 bundled
    // it too; confirm the licence still covers new builds before shipping.
    uid: 'ESV',
    title: 'English Standard Version',
    database: { filename: 'esv_v2.db', assetId: require('../assets/esv_v2.db') },
    hebrewLexicons: ['@BdbMedDef'],
    greekLexicons: ['@MounceMedDef'],
  },
  {
    uid: '和合本 (简)',
    title: '和合本 (简体字)',
    database: { filename: 'cuvs_v2.db', assetId: require('../assets/cuvs_v2.db') },
    wordSpacing: false,
    hebrewLexicons: ['@zh_Definition'],
    greekLexicons: ['@zh_Definition'],
  },
  {
    // Built from eBible.org's public-domain spaRV1909eb module, which has Strong's numbers.
    uid: 'RV1909',
    title: 'La Santa Biblia Reina-Valera 1909',
    database: { filename: 'spaRV1909_v2.db', assetId: require('../assets/spaRV1909_v2.db') },
    hebrewLexicons: ['@es_Definition', '@BdbMedDef'],
    greekLexicons: ['@es_Definition', '@MounceMedDef'],
  },
  // Built from the OSIS source of STEP's THGNT and THOT modules (`thgnt` and `thot` targets).
  // THGNT is under copyright, with permission to distribute granted to STEPBible.
  {
    uid: 'THGNT',
    title: 'Tyndale House Greek New Testament',
    database: { filename: 'thgnt_v1.db', assetId: require('../assets/thgnt_v1.db') },
    hebrewLexicons: ['@BdbMedDef'],
    greekLexicons: ['@MounceMedDef'],
  },
  {
    uid: 'THOT',
    title: 'Translators Hebrew Old Testament',
    database: { filename: 'thot_v1.db', assetId: require('../assets/thot_v1.db') },
    hebrewLexicons: ['@BdbMedDef'],
    greekLexicons: ['@MounceMedDef'],
    rightToLeft: true,
    joinsWords: true,
  },
]

export const LEXICON_MODULE: LexiconModule = {
  database: { filename: 'lexicons_v2.db', assetId: require('../assets/lexicons_v2.db') },
}

/** Databases bundled by app version 3.0 (TypeORM schema), deleted on upgrade. */
export const LEGACY_DATABASE_FILES = ['esv_v1.db', 'cuvs_v1.db', 'spaRV1909_v1.db', 'lexicons_v1.db']

const testingColors = ['magenta', 'cyan', 'red', 'orange', 'green']

export function randomColor() {
  const index = Math.floor(Math.random() * 4)
  return testingColors[index]
}
