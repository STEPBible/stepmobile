/**
 * The parts of expo-sqlite the app uses, on Node's built-in SQLite. The app's own database driver,
 * BibleEngine's SQL and the full-text search all run for real; only the native module is replaced.
 */
import { DatabaseSync } from 'node:sqlite'

import { buildDatabase } from './bibles'

const imported = new Map<string, DatabaseSync>()

const bindable = (value: any) =>
  typeof value === 'boolean' ? Number(value) : value === undefined ? null : value

const connect = (database: DatabaseSync) => ({
  prepareAsync: async (sql: string) => {
    const statement = database.prepare(sql)
    return {
      executeAsync: async (parameters: any[]) => {
        const rows = statement.all(...parameters.map(bindable)).map((row) => ({ ...row }))
        return { changes: 0, lastInsertRowId: 0, getAllAsync: async () => rows }
      },
      finalizeAsync: async () => {},
    }
  },
  closeAsync: async () => database.close(),
})

export const importDatabaseFromAssetAsync = jest.fn(async (filename: string, _asset: object) => {
  if (!imported.has(filename)) imported.set(filename, await buildDatabase(filename))
})

export const openDatabaseAsync = jest.fn(async (filename: string) => {
  const database = imported.get(filename)
  if (!database) throw new Error(`${filename} was opened before it was imported`)
  return connect(database)
})

export const deleteDatabaseAsync = jest.fn(async (_filename: string) => {})
