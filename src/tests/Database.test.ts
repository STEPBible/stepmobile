import * as SQLite from 'expo-sqlite'

import { getBibleEngine } from '../Database'

const importDatabase = SQLite.importDatabaseFromAssetAsync as jest.Mock

beforeEach(() => importDatabase.mockClear())

describe('getBibleEngine', () => {
  it('copies a bundled database into place and reads it', async () => {
    const engine = await getBibleEngine({ filename: 'esv_v2.db', assetId: 7 })
    expect(importDatabase).toHaveBeenCalledWith('esv_v2.db', { assetId: 7 })
    const books = await engine.getBooksForVersionUid('ESV')
    expect(books.map((book) => [book.osisId, book.chaptersCount])).toEqual([
      ['Gen', [1, 1]],
      ['Ps', [1]],
      ['Matt', [2, 1, 1]],
    ])
  })

  it('opens each database once, even when asked for it twice at the same time', async () => {
    const bundled = { filename: 'cuvs_v2.db', assetId: 1 }
    const [first, second] = await Promise.all([getBibleEngine(bundled), getBibleEngine(bundled)])
    expect(first).toBe(second)
    expect(importDatabase).toHaveBeenCalledTimes(1)
  })

  it('can be tried again after a failed import, such as a full disk', async () => {
    const bundled = { filename: 'spaRV1909_v2.db', assetId: 1 }
    importDatabase.mockRejectedValueOnce(new Error('disk full'))
    await expect(getBibleEngine(bundled)).rejects.toThrow('disk full')
    const books = await (await getBibleEngine(bundled)).getBooksForVersionUid('RV1909')
    expect(books[0].title).toBe('Mateo')
  })

  it('takes work asked for at the same time in turn', async () => {
    const { db } = await getBibleEngine({ filename: 'esv_v2.db', assetId: 1 })
    // SQLite refuses to begin a transaction inside another on the same connection
    const countBooks = () =>
      db.transaction().execute((tx) => tx.selectFrom('bible_book').select('osisId').execute())
    const counts = await Promise.all([countBooks(), countBooks(), countBooks()])
    expect(counts.map((books) => books.length)).toEqual([3, 3, 3])
  })

  it('keeps working after a query fails', async () => {
    const engine = await getBibleEngine({ filename: 'esv_v2.db', assetId: 1 })
    await expect(engine.db.selectFrom('missing' as any).selectAll().execute()).rejects.toThrow()
    expect(await engine.getBooksForVersionUid('ESV')).toHaveLength(3)
  })
})
