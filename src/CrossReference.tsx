import { IBibleCrossReference } from '@bible-engine/core'
import { observer } from 'mobx-react'
import React from 'react'
import { StyleSheet, TouchableHighlight } from 'react-native'

import bibleStore from './BibleStore'
import { Color, FontFamily, FontSize, getDebugStyles } from './Constants'
import { openSheet } from './navigation'
import Text from './Text'

/** A cross-reference marker; tapping it opens the related verses in a sheet. */
function CrossReference({ crossReferences }: { crossReferences: IBibleCrossReference[] }) {
  return (
    <TouchableHighlight
      onPress={() => openSheet('CrossReferences', { crossReferences })}
      activeOpacity={0.5}
      underlayColor="#C5D8EA"
      style={styles.touchable}
      accessibilityRole="button"
      accessibilityLabel="Related verses"
    >
      <Text style={bibleStore.scaledFontSize(styles.text)}>{crossReferences[0].key}</Text>
    </TouchableHighlight>
  )
}

const styles = StyleSheet.create({
  touchable: {
    marginLeft: -6,
    ...getDebugStyles(),
  },
  text: {
    paddingLeft: 8,
    marginTop: -5,
    paddingRight: 2,
    textAlignVertical: 'top',
    fontSize: FontSize.SMALL,
    color: Color.TYNDALE_BLUE,
    fontFamily: FontFamily.CARDO_ITALIC,
  },
})

export default observer(CrossReference)
