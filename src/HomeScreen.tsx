import { observe } from 'mobx'
import { observer } from 'mobx-react'
import React from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { FAB } from 'react-native-paper'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import bibleStore from './BibleStore'
import { AsyncStorageKey, Margin } from './Constants'
import LoadingScreen from './LoadingScreen'
import NavigationHeader from './NavigationHeader'
import ReaderBlock from './ReaderText'
import useChapterSwipe from './useChapterSwipe'


function ChapterSwipeArea({ children }: { children: React.ReactNode }) {
  const swipeHandlers = useChapterSwipe(
    bibleStore.goToPreviousChapter,
    bibleStore.goToNextChapter
  )
  return (
    <View style={styles.swipeArea} {...swipeHandlers}>
      {children}
    </View>
  )
}

class HomeScreen extends React.Component<any, any> {
  static navigationOptions = {
    headerShown: false,
  }
  flatListRef: any

  state = {
    fontScale: 1,
    chapterSections: [],
  }

  constructor(props) {
    super(props)
    AsyncStorage.getItem(AsyncStorageKey.HAS_LAUNCHED).then(value => {
      const hasLaunched = !!value;
      if (!hasLaunched) {
        props.navigation.navigate('OfflineLoading')
      }
    })
  }

  async componentDidMount() {
    observe(bibleStore, 'chapterSections', (value) => {
      this.setState({ ...this.state, chapterSections: value.newValue })
      // only a new chapter (not another section appended to it) resets the scroll position
      if (!value.newValue || value.newValue.length <= 1) this.scrollToTop()
    })
    observe(bibleStore, 'fontScale', () => {
      // This component doesnt react to BibleStore.fontScale updates, for some reason
      // So we have to set the fontScale in the local component state
      this.setState({ ...this.state, fontScale: bibleStore.fontScale })
    })
    this.setState({
      ...this.state,
      fontScale: bibleStore.fontScale,
      chapterSections: bibleStore.chapterSections,
    })
  }

  renderFlatlistItem = ({ item }) => <ReaderBlock content={item} />

  // FlatList only reports "end reached" once per content length, so a chapter whose first sections
  // don't fill the screen (e.g. Luke 6 on a tablet) would never load more. Keep loading sections
  // until the content is taller than the viewport, so the list becomes scrollable.
  listHeight = 0
  contentHeight = 0
  loadMoreIfListIsNotFull = () => {
    if (this.listHeight > 0 && this.contentHeight > 0 && this.contentHeight < this.listHeight) {
      bibleStore.loadAnotherSection()
    }
  }
  onListLayout = (event: any) => {
    this.listHeight = event.nativeEvent.layout.height
    this.loadMoreIfListIsNotFull()
  }
  onListContentSizeChange = (_width: number, height: number) => {
    this.contentHeight = height
    this.loadMoreIfListIsNotFull()
  }

  scrollToTop = () => {
    if (this.flatListRef) {
      this.flatListRef.scrollToOffset({ animated: false, offset: 0 })
    }
  }

  render() {
    // read observables here: reads inside the safe-area Consumer's render prop aren't tracked
    const showChapterButtons = bibleStore.fontsAreReady
    const hasPreviousChapter = showChapterButtons && !!bibleStore.previousRange
    const hasNextChapter = showChapterButtons && !!bibleStore.nextRange
    return (
      <SafeAreaInsetsContext.Consumer>
        {insets => (
          <React.Fragment>
            <View style={{ height: insets?.top || 0 }} />
            <NavigationHeader />
            <ChapterSwipeArea>
              <FlatList
                data={this.state.chapterSections}
                ref={ref => {
            this.flatListRef = ref
          }}
                renderItem={this.renderFlatlistItem}
                bounces={false}
                keyExtractor={(item, index) => `flatlist-item-${index}`}
                contentContainerStyle={styles.container}
                onEndReached={bibleStore.loadAnotherSection}
                onLayout={this.onListLayout}
                onContentSizeChange={this.onListContentSizeChange}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={LoadingScreen}
              />
            </ChapterSwipeArea>
            <FAB
              visible={hasPreviousChapter}
              size="small"
              style={this.prevChapterButtonStyle(insets?.bottom || 0)}
              icon="chevron-left"
              onPress={bibleStore.goToPreviousChapter}
            />
            <FAB
              visible={hasNextChapter}
              size="small"
              style={this.nextChapterButtonStyle(insets?.bottom || 0)}
              icon="chevron-right"
              onPress={bibleStore.goToNextChapter}
            />
          </React.Fragment>
        )}
      </SafeAreaInsetsContext.Consumer>
    )
  }

  prevChapterButtonStyle = (bottomInset: number) => ({
    ...styles.chapterButton,
    bottom: DEFAULT_NAV_BUTTONS_INSET + bottomInset,
    left: DEFAULT_NAV_BUTTONS_INSET,
  })

  nextChapterButtonStyle = (bottomInset: number) => ({
    ...styles.chapterButton,
    bottom: DEFAULT_NAV_BUTTONS_INSET + bottomInset,
    right: DEFAULT_NAV_BUTTONS_INSET,
  })
}

const DEFAULT_NAV_BUTTONS_INSET = 16

const styles = StyleSheet.create({
  container: {
    marginLeft: Margin.LARGE,
    marginRight: Margin.LARGE,
    marginTop: Margin.LARGE,
    paddingBottom: 96,
  },
  container__footer: {
    alignItems: 'center',
    color: '#848584',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    textAlign: 'center',
  },
  swipeArea: {
    flex: 1,
  },
  chapterButton: {
    position: 'absolute',
  },
  footer: {
    flex: 1,
    margin: Margin.LARGE,
    marginBottom: Margin.LARGE * 2,
  },
})

export default observer(HomeScreen)
