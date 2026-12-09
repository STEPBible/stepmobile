import { useNavigation } from '@react-navigation/native'
import React from 'react'

/**
 * Gives a class component the `navigation` prop, like React Navigation 4's `withNavigation`.
 * Screens rendered by the navigator get `navigation` already and don't need this.
 */
export function withNavigation<P extends { navigation?: any }>(
  Component: React.ComponentType<P>
): React.ComponentType<Omit<P, 'navigation'>> {
  return function WithNavigation(props) {
    const navigation = useNavigation()
    return <Component {...(props as P)} navigation={navigation} />
  }
}
