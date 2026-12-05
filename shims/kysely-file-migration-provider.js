// Kysely's FileMigrationProvider loads migrations with a dynamic `import(path)`, which Hermes
// can't compile. The app never runs file-based migrations, so Metro resolves the module here.
export class FileMigrationProvider {
  constructor() {
    throw new Error('FileMigrationProvider is not available in the app bundle')
  }
}
