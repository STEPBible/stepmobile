import { observer } from 'mobx-react'
import React from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { Button, Text, TouchableRipple } from 'react-native-paper'

import bibleStore from './BibleStore'
import { FontSize, Margin, Theme } from './Constants'

function openFeedbackEmail() {
  const EMAIL = 'feedback@stepbible.org'
  const SUBJECT = 'STEP Bible App Feedback'
  Linking.openURL(`mailto:${EMAIL}?subject=${encodeURIComponent(SUBJECT)}`)
}

const THEMES: [Theme, string][] = [
  [Theme.AUTO, 'Auto'],
  [Theme.LIGHT, 'Light'],
  [Theme.DARK, 'Dark'],
]

/** Font size, theme and feedback; presented as a native form sheet (see App.tsx). */
function QuickSettings() {
  const buttonBackground = { backgroundColor: bibleStore.isDarkTheme ? '#222222' : '#DAD9D9' }
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <TouchableRipple
          onPress={bibleStore.decreaseFontSize}
          style={[styles.fontButton, styles.fontButtonLeft, buttonBackground]}
          accessibilityLabel="Decrease text size"
        >
          <Text style={styles.fontDecreaseText}>A -</Text>
        </TouchableRipple>
        <TouchableRipple
          onPress={bibleStore.increaseFontSize}
          style={[styles.fontButton, styles.fontButtonRight, buttonBackground]}
          accessibilityLabel="Increase text size"
        >
          <Text style={styles.fontIncreaseText}>A +</Text>
        </TouchableRipple>
      </View>
      <Text style={styles.themeLabel}>THEME</Text>
      <View style={styles.row}>
        {THEMES.map(([theme, label]) => (
          <Button
            key={theme}
            style={styles.themeButton}
            onPress={() => bibleStore.setTheme(theme)}
            mode={bibleStore.theme === theme ? 'contained' : 'outlined'}
          >
            {label}
          </Button>
        ))}
      </View>
      <Button style={styles.feedback} onPress={openFeedbackEmail} icon="comment-alert" mode="text">
        Send Feedback
      </Button>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingTop: Margin.EXTRA_LARGE,
    paddingBottom: Margin.EXTRA_LARGE,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Margin.SMALL,
  },
  fontButton: {
    alignItems: 'center',
    borderRadius: 4,
    justifyContent: 'center',
    width: 100,
    height: 70,
  },
  fontButtonLeft: { marginRight: Margin.EXTRA_SMALL },
  fontButtonRight: { marginLeft: Margin.EXTRA_SMALL },
  fontDecreaseText: { fontSize: FontSize.LARGE },
  fontIncreaseText: { fontSize: FontSize.EXTRA_LARGE },
  themeLabel: { marginTop: Margin.LARGE * 1.5 },
  themeButton: { borderRadius: 0 },
  feedback: { marginTop: Margin.LARGE * 1.5 },
})

export default observer(QuickSettings)
