import { IDictionaryEntry } from '@bible-engine/core'
import { NativeStackScreenProps } from '@react-navigation/native-stack'
import { observer } from 'mobx-react'
import React, { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import bibleStore, { isStrongsNumber } from './BibleStore'
import { Color, FontFamily, FontSize, Margin } from './Constants'
import HtmlText from './HtmlText'
import {
  getSheetPayload,
  releaseSheetPayload,
  RootStackParamList,
  SheetName,
  SheetPayloads,
} from './navigation'
import Text from './Text'

/** The payload a sheet was opened with; released when the sheet closes. */
function useSheetPayload<S extends SheetName>(payloadId: string): SheetPayloads[S] | undefined {
  const [payload] = useState(() => getSheetPayload<S>(payloadId))
  useEffect(() => () => releaseSheetPayload(payloadId), [payloadId])
  return payload
}

const scaled = (style: object) => bibleStore.scaledFontSize(style)

// Strong's

function DefinitionHeader({ entry }: { entry: IDictionaryEntry }) {
  return (
    <Text selectable style={styles.header}>
      <Text style={scaled(styles.headerGloss)}>{`'${entry.gloss || ''}' `}</Text>
      <Text style={scaled(styles.headerParen)}>(</Text>
      {entry.transliteration ? (
        <Text style={scaled(styles.headerTransliteration)}>{`${entry.transliteration} – `}</Text>
      ) : null}
      <Text style={scaled(styles.headerLemma)}>{entry.lemma || ''}</Text>
      <Text style={scaled(styles.headerParen)}>)</Text>
    </Text>
  )
}

function Definition({ entry }: { entry: IDictionaryEntry }) {
  return (
    <View style={styles.definition}>
      <DefinitionHeader entry={entry} />
      <HtmlText html={entry.content || ''} style={scaled(styles.definitionBody)} />
      <Text style={scaled(styles.strongsReference)}>{`Strong's ${entry.strong}`}</Text>
    </View>
  )
}

export const StrongsSheet = observer(function StrongsSheet({
  route,
}: NativeStackScreenProps<RootStackParamList, 'Strongs'>) {
  const payload = useSheetPayload<'Strongs'>(route.params.payloadId)
  const [definitions, setDefinitions] = useState<(IDictionaryEntry | null)[] | undefined>()

  // lets the word that opened the sheet drop its highlight
  useEffect(() => () => payload?.onClose?.(), [payload])

  useEffect(() => {
    if (!payload) return
    let current = true
    bibleStore
      .lookupStrongs(payload.strongs)
      .then((result) => current && setDefinitions(result))
      .catch((error) => {
        console.warn('Strong’s lookup failed', error)
        if (current) setDefinitions([])
      })
    return () => {
      current = false
    }
  }, [payload])

  const found = (definitions || []).filter((entry): entry is IDictionaryEntry => !!entry)
  return (
    <ScrollView contentContainerStyle={styles.sheet}>
      {definitions === undefined ? (
        <Text style={styles.message}>Looking it up…</Text>
      ) : found.length ? (
        found.map((entry, index) => <Definition key={`${entry.strong}-${index}`} entry={entry} />)
      ) : (
        <Text style={styles.message}>
          {`Sorry, no definition for Strong's reference: ${(payload?.strongs || [])
            .filter(isStrongsNumber)
            .join(', ')}`}
        </Text>
      )}
    </ScrollView>
  )
})

// Cross-references

export const CrossReferencesSheet = observer(function CrossReferencesSheet({
  route,
}: NativeStackScreenProps<RootStackParamList, 'CrossReferences'>) {
  const payload = useSheetPayload<'CrossReferences'>(route.params.payloadId)
  const crossReferences = payload?.crossReferences || []
  const [verses, setVerses] = useState<string[]>([])

  useEffect(() => {
    let current = true
    bibleStore.getVerseContents(crossReferences).then((result) => current && setVerses(result))
    return () => {
      current = false
    }
  }, [crossReferences])

  return (
    <ScrollView contentContainerStyle={styles.sheet}>
      <Text style={scaled(styles.title)}>Related Verses</Text>
      {crossReferences.map((reference, index) => (
        <View key={index} style={styles.item}>
          <Text selectable style={scaled(styles.reference)}>
            {reference.label}
          </Text>
          <Text selectable style={scaled(styles.verse)}>
            {verses[index] ?? ''}
          </Text>
        </View>
      ))}
    </ScrollView>
  )
})

// Footnotes

/** Renders a note's document content, keeping its bold and italic groups. */
function NoteContent({ node }: { node: any }): React.ReactNode {
  if (!node) return null
  if (typeof node.content === 'string') {
    return node.skipSpace === 'after' || node.skipSpace === 'both' ? node.content : `${node.content} `
  }
  const children = (node.contents || []).map((child: any, index: number) => (
    <NoteContent key={index} node={child} />
  ))
  if (node.groupType === 'bold') return <Text style={styles.noteBold}>{children}</Text>
  if (node.groupType === 'italic' || node.groupType === 'emphasis') {
    return <Text style={styles.noteItalic}>{children}</Text>
  }
  return <>{children}</>
}

export const FootnotesSheet = observer(function FootnotesSheet({
  route,
}: NativeStackScreenProps<RootStackParamList, 'Footnotes'>) {
  const payload = useSheetPayload<'Footnotes'>(route.params.payloadId)
  return (
    <View style={styles.sheet}>
      {(payload?.notes || []).map((note, index) => (
        <Text key={index} selectable style={scaled(styles.verse)}>
          {note.key ? <Text style={scaled(styles.noteKey)}>{`${note.key}) `}</Text> : null}
          <NoteContent node={note.content} />
        </Text>
      ))}
    </View>
  )
})

const styles = StyleSheet.create({
  sheet: {
    padding: Margin.LARGE,
    paddingTop: Margin.EXTRA_LARGE,
    paddingBottom: Margin.EXTRA_LARGE * 2,
  },
  message: {
    color: 'gray',
    fontFamily: FontFamily.OPEN_SANS,
    fontSize: FontSize.SMALL,
    textAlign: 'center',
    marginTop: Margin.LARGE,
  },
  definition: {
    marginBottom: Margin.EXTRA_LARGE,
  },
  header: {
    paddingBottom: Margin.SMALL,
    marginBottom: Margin.SMALL,
    borderBottomColor: 'gray',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerGloss: { fontFamily: FontFamily.CARDO_BOLD, fontSize: FontSize.LARGE },
  headerParen: { fontFamily: FontFamily.CARDO, fontSize: FontSize.LARGE },
  headerTransliteration: { fontFamily: FontFamily.CARDO_ITALIC, fontSize: FontSize.LARGE },
  headerLemma: { fontFamily: FontFamily.CARDO_BOLD, fontSize: FontSize.LARGE },
  definitionBody: { fontSize: FontSize.SMALL, lineHeight: FontSize.SMALL * 1.45 },
  strongsReference: {
    fontFamily: FontFamily.CARDO_ITALIC,
    fontSize: FontSize.EXTRA_SMALL,
    color: Color.TYNDALE_BLUE,
    marginTop: Margin.SMALL,
  },
  title: {
    fontFamily: FontFamily.OPEN_SANS_SEMIBOLD,
    fontSize: FontSize.MEDIUM,
    marginBottom: Margin.MEDIUM,
  },
  item: { marginBottom: Margin.MEDIUM },
  reference: { fontFamily: FontFamily.CARDO_BOLD, fontSize: FontSize.MEDIUM },
  verse: {
    fontFamily: FontFamily.CARDO,
    fontSize: FontSize.MEDIUM,
    lineHeight: FontSize.MEDIUM * 1.4,
    marginBottom: Margin.SMALL,
  },
  noteKey: { fontFamily: FontFamily.CARDO_ITALIC, color: Color.TYNDALE_BLUE },
  noteBold: { fontFamily: FontFamily.CARDO_BOLD },
  noteItalic: { fontFamily: FontFamily.CARDO_ITALIC },
})
