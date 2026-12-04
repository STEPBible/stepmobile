import { BibleEngine } from '@bible-engine/core'
import * as SQLite from 'expo-sqlite'
import {
  CompiledQuery,
  DatabaseConnection,
  Dialect,
  Driver,
  Kysely,
  ParseJSONResultsPlugin,
  QueryResult,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from 'kysely'

/**
 * A database bundled with the app. `filename` carries a version suffix: bump it whenever the
 * bundled file changes, because an already-imported database is never overwritten.
 */
export interface BundledDatabase {
  filename: string
  assetId: number
}

/**
 * Kysely dialect over expo-sqlite's async API, so queries (notably FTS searches) don't block
 * the JS thread. expo-sqlite gives us a single connection, so access is serialized.
 */
class ExpoSqliteDialect implements Dialect {
  constructor(private database: SQLite.SQLiteDatabase) {}
  createAdapter() {
    return new SqliteAdapter()
  }
  createDriver(): Driver {
    return new ExpoSqliteDriver(this.database)
  }
  createIntrospector(db: Kysely<any>) {
    return new SqliteIntrospector(db)
  }
  createQueryCompiler() {
    return new SqliteQueryCompiler()
  }
}

class ExpoSqliteDriver implements Driver {
  private connection: ExpoSqliteConnection
  private queue: Promise<void> = Promise.resolve()
  private release?: () => void

  constructor(database: SQLite.SQLiteDatabase) {
    this.connection = new ExpoSqliteConnection(database)
  }

  async init() {}

  async acquireConnection(): Promise<DatabaseConnection> {
    const previous = this.queue
    let release!: () => void
    this.queue = new Promise((resolve) => (release = resolve))
    await previous
    this.release = release
    return this.connection
  }

  async releaseConnection() {
    const release = this.release
    this.release = undefined
    release?.()
  }

  async beginTransaction(connection: DatabaseConnection) {
    await connection.executeQuery(CompiledQuery.raw('begin'))
  }
  async commitTransaction(connection: DatabaseConnection) {
    await connection.executeQuery(CompiledQuery.raw('commit'))
  }
  async rollbackTransaction(connection: DatabaseConnection) {
    await connection.executeQuery(CompiledQuery.raw('rollback'))
  }

  async destroy() {
    await this.connection.close()
  }
}

class ExpoSqliteConnection implements DatabaseConnection {
  constructor(private database: SQLite.SQLiteDatabase) {}

  async executeQuery<R>(query: CompiledQuery): Promise<QueryResult<R>> {
    const statement = await this.database.prepareAsync(query.sql)
    try {
      const result = await statement.executeAsync<R>(query.parameters as SQLite.SQLiteBindValue[])
      const rows = await result.getAllAsync()
      return {
        rows,
        numAffectedRows: BigInt(result.changes),
        insertId: BigInt(result.lastInsertRowId),
      }
    } finally {
      await statement.finalizeAsync()
    }
  }

  async *streamQuery<R>(query: CompiledQuery): AsyncIterableIterator<QueryResult<R>> {
    const { rows } = await this.executeQuery<R>(query)
    for (const row of rows) yield { rows: [row] }
  }

  async close() {
    await this.database.closeAsync()
  }
}

const engines = new Map<string, Promise<BibleEngine>>()

/**
 * Copies a bundled database into the app's SQLite directory on first use, then opens a
 * BibleEngine on it. Engines are cached, so each database is opened once per app session.
 */
export function getBibleEngine(bundled: BundledDatabase): Promise<BibleEngine> {
  let engine = engines.get(bundled.filename)
  if (!engine) {
    engine = (async () => {
      await SQLite.importDatabaseFromAssetAsync(bundled.filename, {
        assetId: bundled.assetId,
      })
      const database = await SQLite.openDatabaseAsync(bundled.filename)
      const db = new Kysely<any>({
        dialect: new ExpoSqliteDialect(database),
        plugins: [new ParseJSONResultsPlugin()],
      })
      return new BibleEngine(db, { dbType: 'sqlite' })
    })()
    // let a failed import be retried later instead of caching the rejection
    engine.catch(() => engines.delete(bundled.filename))
    engines.set(bundled.filename, engine)
  }
  return engine
}
