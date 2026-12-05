import {
  DarkTheme as NavigationDark,
  DefaultTheme as NavigationLight,
  NavigationContainer,
} from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { StatusBar } from 'expo-status-bar'
import { observer } from 'mobx-react'
import * as React from 'react'
import { MD2DarkTheme, MD2LightTheme, PaperProvider } from 'react-native-paper'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import bibleStore from './BibleStore'
import BookScreen from './BookScreen'
import HomeScreen from './HomeScreen'
import OfflineLoadingScreen from './OfflineLoadingScreen'
import OfflineSuccessScreen from './OfflineSuccessScreen'
import OnboardingScreen from './OnboardingScreen'
import QuickSettings from './QuickSettings'
import SearchScreen from './SearchScreen'
import VersionScreen from './VersionScreen'
import { navigationRef, RootStackParamList } from './navigation'
import { CrossReferencesSheet, FootnotesSheet, StrongsSheet } from './sheets'

// The app was designed against Paper's Material 2 themes; keep that look.
const PaperLight = {
  ...MD2LightTheme,
  roundness: 2,
  colors: { ...MD2LightTheme.colors, primary: 'black', text: 'black', accent: '#F9F9F9' },
}
const PaperDark = {
  ...MD2DarkTheme,
  roundness: 2,
  colors: { ...MD2DarkTheme.colors, primary: 'white', text: 'white', accent: '#333333' },
}

const Stack = createNativeStackNavigator<RootStackParamList>()

// native iOS sheets (UISheetPresentationController); a bottom sheet on Android
const sheetOptions = {
  presentation: 'formSheet',
  headerShown: false,
  sheetGrabberVisible: true,
  sheetCornerRadius: 24,
} as const

class App extends React.Component<any, any> {
  componentDidMount() {
    bibleStore.initialize().catch((error) => console.error('initialization failed', error))
  }

  render() {
    const isDark = bibleStore.isDarkTheme
    return (
      <SafeAreaProvider>
        <PaperProvider theme={isDark ? PaperDark : PaperLight}>
          {/* Shown, not hidden: phones keep the camera cutout's inset either way, so a hidden status
              bar only leaves an empty band. Icons follow the app's theme, which can differ from
              the system's (the Light/Dark setting). */}
          <StatusBar style={isDark ? 'light' : 'dark'} />
          {bibleStore.cacheIsRestored ? (
            <NavigationContainer ref={navigationRef} theme={isDark ? NavigationDark : NavigationLight}>
              <Stack.Navigator screenOptions={{ presentation: 'modal' }}>
                <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
                <Stack.Screen name="Search" component={SearchScreen} options={{ headerShown: false }} />
                <Stack.Screen name="Books" component={BookScreen} options={{ title: 'Books' }} />
                <Stack.Screen name="Versions" component={VersionScreen} options={{ title: 'Versions' }} />
                <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
                <Stack.Screen
                  name="OfflineLoading"
                  component={OfflineLoadingScreen}
                  options={{ headerShown: false, gestureEnabled: false }}
                />
                <Stack.Screen
                  name="Strongs"
                  component={StrongsSheet}
                  options={{ ...sheetOptions, sheetAllowedDetents: [0.5, 1] }}
                />
                <Stack.Screen
                  name="CrossReferences"
                  component={CrossReferencesSheet}
                  options={{ ...sheetOptions, sheetAllowedDetents: [0.5, 1] }}
                />
                <Stack.Screen
                  name="Footnotes"
                  component={FootnotesSheet}
                  options={{ ...sheetOptions, sheetAllowedDetents: 'fitToContents' }}
                />
                <Stack.Screen
                  name="Settings"
                  component={QuickSettings}
                  options={{ ...sheetOptions, sheetAllowedDetents: 'fitToContents' }}
                />
                <Stack.Screen
                  name="OfflineSuccess"
                  component={OfflineSuccessScreen}
                  options={{ headerShown: false }}
                />
              </Stack.Navigator>
            </NavigationContainer>
          ) : null}
        </PaperProvider>
      </SafeAreaProvider>
    )
  }
}

export default observer(App)
