import { act, fireEvent, render, screen } from '@testing-library/react-native'
import React from 'react'

import bibleStore from '../BibleStore'
import SearchScreen from '../SearchScreen'

const result = (content: string, versionVerse: number) => ({
  versionUid: 'ESV',
  versionBook: 40,
  versionChapter: 2,
  versionVerse,
  content,
})

const navigation = { goBack: jest.fn() }
let search: jest.SpyInstance

const openSearch = () => render(<SearchScreen navigation={navigation} />)
const type = (text: string) => fireEvent.changeText(screen.getByPlaceholderText('Search...'), text)
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  search = jest.spyOn(bibleStore, 'search').mockResolvedValue([])
})
afterEach(() => jest.restoreAllMocks())

it('searches once typing pauses, not on every key', async () => {
  await openSearch()
  await type('w')
  await type('wi')
  await wait(100)
  await type('wise')
  expect(search).not.toHaveBeenCalled()
  await wait(200)
  expect(search.mock.calls).toEqual([['wise']])
})

it('ignores the results of an earlier search that finishes late', async () => {
  let finishFirst!: (results: any[]) => void
  search.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
  search.mockResolvedValueOnce([result('newer', 2)])
  await openSearch()
  await type('old')
  await wait(200)
  await type('new')
  await wait(200)
  expect(screen.getByText('newer')).toBeOnTheScreen()
  await act(async () => finishFirst([result('older', 1)]))
  expect(screen.getByText('newer')).toBeOnTheScreen()
  expect(screen.queryByText('older')).toBeNull()
})

it('shows results without the search engine’s highlighting tags', async () => {
  search.mockResolvedValue([result('There came <b>wise</b> men', 1)])
  await openSearch()
  await type('wise')
  await wait(200)
  expect(screen.getByText('There came wise men')).toBeOnTheScreen()
})

it('clears the results, and cancels a search about to start', async () => {
  search.mockResolvedValue([result('There came wise men', 1)])
  await openSearch()
  await type('wise')
  await wait(200)
  await type('wise m')
  const buttons = screen.getAllByRole('button')
  await fireEvent.press(buttons[1]) // after the back button
  await wait(500)
  expect(screen.queryByText('There came wise men')).toBeNull()
  expect(screen.getByText('Search Anything')).toBeOnTheScreen()
  expect(search).toHaveBeenCalledTimes(1)
})

it('removes the earlier results when a search fails', async () => {
  jest.spyOn(console, 'warn').mockImplementation()
  search.mockResolvedValueOnce([result('There came wise men', 1)])
  search.mockRejectedValueOnce(new Error('syntax error'))
  await openSearch()
  await type('wise')
  await wait(200)
  await type('wise men')
  await wait(200)
  expect(screen.queryByText('There came wise men')).toBeNull()
})

it('survives a search that fails', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation()
  search.mockRejectedValueOnce(new Error('syntax error'))
  await openSearch()
  await type('AND')
  await wait(200)
  expect(warn).toHaveBeenCalled()
  search.mockResolvedValueOnce([result('There came wise men', 1)])
  await type('wise')
  await wait(200)
  expect(screen.getByText('There came wise men')).toBeOnTheScreen()
})
