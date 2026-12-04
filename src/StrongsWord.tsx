import { observer } from 'mobx-react'
import React from 'react'
import { Platform, StyleSheet, TouchableHighlight, View } from 'react-native'

import bibleStore from './BibleStore'
import { FontFamily, FontSize, getDebugStyles, Margin } from './Constants'
import { openSheet } from './navigation'
import Text from './Text'

interface Props {
  phrase: string
  strongs: string[]
}

/** A word tagged with Strong's numbers; tapping it opens the lexicon sheet. */
function StrongsWord({ phrase, strongs }: Props) {
  const textStyle = bibleStore.scaledFontSize(styles.strongWordText)
  if (bibleStore.showStrongs === false) {
    return (
      <View>
        <Text style={textStyle}>{phrase}</Text>
      </View>
    )
  }
  return (
    <TouchableHighlight
      onPress={() => openSheet('Strongs', { strongs })}
      activeOpacity={0.5}
      underlayColor="#C5D8EA"
      style={styles.strongWord}
      accessibilityRole="button"
      accessibilityHint="Shows the original-language word and its definition"
    >
      <Text
        style={{
          ...textStyle,
          textDecorationColor:
            Platform.OS === 'ios' ? (bibleStore.isDarkTheme ? '#666666' : '#bbbbbb') : undefined,
          textDecorationLine: Platform.OS === 'ios' ? 'underline' : undefined,
        }}
      >
        {phrase}
      </Text>
    </TouchableHighlight>
  )
}

const styles = StyleSheet.create({
  strongWord: {
    ...getDebugStyles(),
  },
  strongWordText: {
    // one underline per platform: iOS draws `textDecorationLine` (set in render) and Android
    // the border. The New Architecture draws borders on iOS text too, which doubled the line.
    ...Platform.select({ android: { borderBottomWidth: 1, borderBottomColor: 'gray' } }),
    fontFamily: FontFamily.CARDO,
    fontSize: FontSize.MEDIUM,
    marginBottom: Margin.EXTRA_SMALL,
    marginLeft: 3,
    marginRight: 3,
  },
})

export default observer(StrongsWord)
