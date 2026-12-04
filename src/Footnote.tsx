import { IBibleNote } from '@bible-engine/core'
import { observer } from 'mobx-react'
import React from 'react'
import { StyleSheet, TouchableHighlight } from 'react-native'

import bibleStore from './BibleStore'
import { Color, FontFamily, FontSize, getDebugStyles } from './Constants'
import { openSheet } from './navigation'
import Text from './Text'

/** A footnote marker; tapping it opens the note text in a sheet. */
function Footnote({ notes }: { notes: IBibleNote[] }) {
  return (
    <TouchableHighlight
      onPress={() => openSheet('Footnotes', { notes })}
      activeOpacity={0.5}
      underlayColor="#C5D8EA"
      style={styles.touchable}
      accessibilityRole="button"
      accessibilityLabel="Footnote"
    >
      {/* keys are lettered per chapter when a chapter loads (see letterFootnotes) */}
      <Text style={bibleStore.scaledFontSize(styles.text)}>{notes.map((note) => note.key).join(',')}</Text>
    </TouchableHighlight>
  )
}

const styles = StyleSheet.create({
  touchable: {
    marginLeft: -4,
  },
  text: {
    marginTop: -4,
    paddingRight: 7,
    textAlignVertical: 'top',
    fontSize: FontSize.SMALL,
    color: Color.TYNDALE_BLUE,
    fontFamily: FontFamily.CARDO_ITALIC,
    ...getDebugStyles(),
  },
})

export default observer(Footnote)
