/** Verses containing all of `required`, without those that also contain any of `excluded`. */
export interface SearchClause {
  required: string
  excluded: string[]
}

// a quoted phrase, or a run without spaces
const TOKEN = /"[^"]*"|(?<!\S)'[^']*'(?!\S)|\S+/g

/**
 * Reads AND, OR and NOT in capitals as operators; in lowercase or in quotes they are ordinary words.
 * A verse matches the query if it matches any of the clauses, which OR separates.
 *
 * The result is lowercase: the search engine hands words to SQLite full-text search unquoted, where
 * capital operators are syntax. It also turns each word into a prefix match, which is why the
 * operators are applied here instead of being passed through.
 */
export const parseSearchQuery = (query: string): SearchClause[] => {
  const clauses: { required: string[]; excluded: string[] }[] = [{ required: [], excluded: [] }]
  let negate = false

  for (const token of query.match(TOKEN) || []) {
    if (token === 'AND') continue
    if (token === 'NOT') negate = true
    else if (token === 'OR') {
      clauses.push({ required: [], excluded: [] })
      negate = false
    } else if (/[\p{L}\p{N}]/u.test(token)) {
      const clause = clauses[clauses.length - 1]
      clause[negate ? 'excluded' : 'required'].push(token.toLowerCase())
      negate = false
    }
  }

  // full-text search cannot list everything except a word, so a clause needs a word to look for
  return clauses
    .filter((clause) => clause.required.length)
    .map(({ required, excluded }) => ({ required: required.join(' '), excluded }))
}
