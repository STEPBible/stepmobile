/**
 * Whole-app journeys, following the manual QA script in README.md: every screen, the store,
 * navigation and the database are real. Only native modules are replaced.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { runInAction } from 'mobx'
import React from 'react'
import { Linking } from 'react-native'

import App from '../App'
import bibleStore from '../BibleStore'
import { navigationRef } from '../navigation'

const settle = (ms = 0) => act(() => jest.advanceTimersByTimeAsync(ms))
const currentScreen = () => navigationRef.getCurrentRoute()?.name

/** Presses something and waits for the screens and database reads it sets off. */
async function press(element: any) {
  await fireEvent.press(element)
  await settle(1000)
}

async function openApp({ firstLaunch = false } = {}) {
  runInAction(() => {
    bibleStore.cacheIsRestored = false
    bibleStore.bookOsisId = 'Matt'
    bibleStore.versionChapterNum = 1
    bibleStore.versionUid = 'ESV'
    bibleStore.fontScale = 1
  })
  await AsyncStorage.clear()
  if (!firstLaunch) await AsyncStorage.setItem('hasLaunched', 'true')
  await render(<App />)
  await settle(1000)
}

afterEach(() => jest.restoreAllMocks())

it('opens at the first chapter', async () => {
  await openApp()
  expect(currentScreen()).toBe('Home')
  expect(screen.getByText('Matthew 1')).toBeOnTheScreen()
  expect(screen.getByText('The Genealogy of Jesus Christ')).toBeOnTheScreen()
})

it('prepares for offline use on the first launch only', async () => {
  await openApp({ firstLaunch: true })
  expect(currentScreen()).toBe('OfflineLoading')
  // the progress bar counts on from what is on screen, so let each step render
  for (let step = 0; step <= 100; step++) await settle(15)
  expect(currentScreen()).toBe('OfflineSuccess')
  await press(screen.getByText('GET STARTED'))
  expect(currentScreen()).toBe('Home')
  expect(await AsyncStorage.getItem('hasLaunched')).toBe('true')
})

it('goes to a chapter picked from the list of books', async () => {
  await openApp()
  await press(screen.getByText('Matthew 1'))
  expect(currentScreen()).toBe('Books')
  await press(screen.getByText('Genesis'))
  await press(screen.getByText('2'))
  expect(currentScreen()).toBe('Home')
  expect(screen.getByText('Genesis 2')).toBeOnTheScreen()
  expect(screen.getByText('The Seventh Day')).toBeOnTheScreen()
})

it('moves between chapters with the arrow buttons', async () => {
  await openApp()
  const arrows = () => screen.getAllByTestId('fab') // previous, next; they have no labels
  await press(arrows()[0])
  expect(screen.getByText('Matthew 1')).toBeOnTheScreen() // hidden on the first chapter
  await press(arrows()[1])
  expect(screen.getByText('Matthew 2')).toBeOnTheScreen()
  expect(screen.getByText('The Visit of the Wise Men')).toBeOnTheScreen()
  await press(arrows()[0])
  expect(screen.getByText('Matthew 1')).toBeOnTheScreen()
})

it('switches to another version', async () => {
  await openApp()
  await press(screen.getByText('ESV'))
  await press(screen.getByText('La Santa Biblia Reina-Valera 1909'))
  expect(currentScreen()).toBe('Home')
  expect(screen.getByText('Mateo 1')).toBeOnTheScreen()
  expect(screen.getByText(/Libro de la generación/)).toBeOnTheScreen()
})

it('shows the definition of a tapped word', async () => {
  await openApp()
  await press(screen.getByRole('button', { name: 'book' }))
  expect(currentScreen()).toBe('Strongs')
  expect(screen.getByText(/βίβλος/)).toBeOnTheScreen()
  expect(screen.getByText(/a written roll/)).toBeOnTheScreen()
  expect(screen.getByText("Strong's G0976")).toBeOnTheScreen()
})

it('says so when a word has no definition', async () => {
  jest.spyOn(bibleStore, 'lookupStrongs').mockResolvedValueOnce([null])
  await openApp()
  await press(screen.getByRole('button', { name: 'book' }))
  expect(screen.getByText(/no definition for Strong's reference: G0976/)).toBeOnTheScreen()
})

it('shows a footnote', async () => {
  await openApp()
  await press(screen.getByRole('button', { name: 'Footnote' }))
  expect(currentScreen()).toBe('Footnotes')
  expect(screen.getByText(/a\) Or Joshua/)).toBeOnTheScreen()
})

it('loads the rest of a chapter on reaching its end, and shows its cross-references', async () => {
  await openApp()
  expect(screen.queryByText('The Birth of Jesus Christ')).toBeNull()
  await fireEvent(screen.getByText('The Genealogy of Jesus Christ'), 'endReached')
  await settle()
  expect(screen.getByText('The Birth of Jesus Christ')).toBeOnTheScreen()

  await press(screen.getByRole('button', { name: 'Related verses' }))
  expect(currentScreen()).toBe('CrossReferences')
  expect(screen.getByText('Gen 1:1')).toBeOnTheScreen()
  expect(screen.getByText('In the beginning God created the heaven and the earth.')).toBeOnTheScreen()
})

it('loads more of a chapter whose first section leaves the screen partly empty', async () => {
  await openApp()
  const [list] = screen.container.queryAll((element) => element.type === 'RCTScrollView')
  await fireEvent(list, 'layout', { nativeEvent: { layout: { width: 400, height: 800 } } })
  await fireEvent(list, 'contentSizeChange', 400, 300)
  await settle()
  expect(screen.getByText('The Birth of Jesus Christ')).toBeOnTheScreen()
})

it('searches, and goes to the chapter of a result', async () => {
  await openApp()
  const [, searchButton] = screen.getAllByTestId('icon-button') // after Settings; it has no label
  await press(searchButton)
  expect(currentScreen()).toBe('Search')
  await fireEvent.changeText(screen.getByPlaceholderText('Search...'), 'wise men')
  await settle(1000)
  expect(screen.getByText('Matthew 2:1')).toBeOnTheScreen()
  await press(screen.getByText('There came wise men from the east to Jerusalem.'))
  expect(currentScreen()).toBe('Home')
  expect(screen.getByText('Matthew 2')).toBeOnTheScreen()
  expect(screen.getByText('The Visit of the Wise Men')).toBeOnTheScreen()
})

it('changes the text size and theme, and writes to the feedback address', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  await openApp()
  await press(screen.getByRole('button', { name: 'Settings' }))
  expect(currentScreen()).toBe('Settings')

  await press(screen.getByLabelText('Increase text size'))
  await press(screen.getByLabelText('Increase text size'))
  await press(screen.getByLabelText('Decrease text size'))
  expect(bibleStore.fontScale).toBeCloseTo(1.1)

  await press(screen.getByText('Dark'))
  expect(bibleStore.isDarkTheme).toBe(true)
  await press(screen.getByText('Light'))
  expect(bibleStore.isDarkTheme).toBe(false)

  await press(screen.getByText('Send Feedback'))
  expect(openURL).toHaveBeenCalledWith(
    'mailto:feedback@stepbible.org?subject=STEP%20Bible%20App%20Feedback'
  )
})
