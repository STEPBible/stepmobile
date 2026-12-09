import { observer } from 'mobx-react'
import React from 'react'
import { StyleSheet } from 'react-native'
import { Text } from 'react-native-paper'

import bibleStore from './BibleStore'

/** Paper's Text, minus custom font families until the bundled fonts have loaded. */
function FontText(props: React.ComponentProps<typeof Text>) {
  if (bibleStore.fontsAreReady) return <Text {...props} />
  const { style, ...rest } = props
  const { fontFamily, ...styleWithoutFontFamily } = StyleSheet.flatten(style) || {}
  return <Text {...rest} style={styleWithoutFontFamily} />
}

export default observer(FontText)
