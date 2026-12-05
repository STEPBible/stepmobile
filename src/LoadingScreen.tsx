import React, { useEffect, useRef } from 'react'
import { Animated, Dimensions, View } from 'react-native'

import { Margin } from './Constants'

const WIDTH = Dimensions.get('window').width
const SMALL = WIDTH * 0.25
const LARGE = WIDTH * 0.85
const MEDIUM = WIDTH * 0.75

// [width, marginBottom] for each placeholder line, sketching a few paragraphs of text
const LINES: [number, number][] = [
  [SMALL, Margin.SMALL],
  [LARGE, Margin.SMALL],
  [MEDIUM, Margin.SMALL],
  [MEDIUM, Margin.LARGE],
  [LARGE, Margin.SMALL],
  [MEDIUM, Margin.SMALL],
  [SMALL, Margin.LARGE],
  [LARGE, Margin.SMALL],
  [MEDIUM, Margin.SMALL],
  [MEDIUM, Margin.LARGE],
  [LARGE, Margin.SMALL],
  [MEDIUM, Margin.SMALL],
  [SMALL, Margin.LARGE],
  [LARGE, Margin.SMALL],
  [MEDIUM, Margin.SMALL],
]

export default function LoadingScreen() {
  const opacity = useRef(new Animated.Value(0.35)).current

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ])
    )
    pulse.start()
    return () => pulse.stop()
  }, [opacity])

  return (
    <Animated.View style={{ flex: 1, opacity }} accessibilityLabel="Loading chapter">
      {LINES.map(([maxWidth, marginBottom], index) => (
        <View
          key={index}
          style={{ backgroundColor: '#888888', borderRadius: 4, maxWidth, height: 20, marginBottom }}
        />
      ))}
    </Animated.View>
  )
}
