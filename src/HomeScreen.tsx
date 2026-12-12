import { IBibleContent, IBiblePhrase } from '@bible-engine/core'
import { observe } from 'mobx'
import { observer } from 'mobx-react'
import React from 'react'
import { Dimensions, FlatList, StyleSheet, View } from 'react-native'
import { FAB } from 'react-native-paper'
import { SafeAreaInsetsContext } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import bibleStore from './BibleStore'
import {
  AsyncStorageKey, FontFamily, FontSize, getDebugStyles, Margin, Settings
} from './Constants'
import CrossReference from './CrossReference'
import Footnote from './Footnote'
import LoadingScreen from './LoadingScreen'
import NavigationHeader from './NavigationHeader'
import StrongsWord from './StrongsWord'
import Text from './Text'


class HomeScreen extends React.Component<any, any> {
  static navigationOptions = {
    headerShown: false,
  }
  flatListRef: any
  itemNum = 0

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

  renderItem = (content: any, index: number): any => {
    this.itemNum += 1
    if (content.item) {
      content = content.item
    }
    if (!('type' in content) || content.type === 'phrase') {
      return this.renderPhrase(content, index)
    }
    const children: IBibleContent[] = content.contents

    if (content.type === 'section') {
      return <View key={`section-${index}`}>{this.renderSection(content)}</View>
    }
    if (content.type === 'group') {
      return (
        <View key={`group-${index}`}>
          <View style={styles.paragraph}>
            {this.renderVerseNumber(content)}
            {children.map((child, index) => this.renderItem(child, index))}
          </View>
        </View>
      )
    }
  }

  renderSection = (content: any): any => {
    const children: IBibleContent[] = content.contents
    return (
      <View style={styles.section}>
        {content.title ? (
          <Text style={bibleStore.scaledFontSize(styles.title)}>
            {content.title}
          </Text>
        ) : null}
        {children.map((child, index) => this.renderItem(child, index))}
      </View>
    )
  }

  renderVerseNumber = (content: any): any => {
    if (content.numbering) {
      return (
        <Text style={bibleStore.scaledFontSize(styles.verseNumber)}>
          {content.numbering.versionVerseIsStarting}
        </Text>
      )
    }
    return null
  }

  renderCrossReference = (content: any): any => {
    if (
      !Settings.CROSS_REFERENCES_ENABLED ||
      !content.crossReferences ||
      !content.crossReferences.length
    ) {
      return null
    }
    return (
      <CrossReference
        crossReferences={content.crossReferences}
      />
    )
  }

  renderFootnote = (content: IBiblePhrase): any => {
    if (
      !Settings.FOOTNOTES_ENABLED ||
      !content.notes ||
      !content.notes.length
    ) {
      return null
    }
    return <Footnote notes={content.notes} />
  }

  // The gap between words is the right margin of each phrase, and punctuation travels with the
  // word it belongs to (`leading`/`trailing`); both are set by prepareWordSpacing in BibleStore.
  phraseSpacing = (content: any) => ({
    marginRight: content.spaceAfter === false ? 0 : WORD_SPACE * bibleStore.fontScale,
  })

  renderPunctuation = (text?: string) =>
    text ? <Text style={bibleStore.scaledFontSize(styles.phraseText)}>{text}</Text> : null

  renderPhrase = (content: any, index): any => {
    if (content.hidden) return null
    if (content.strongs) {
      return (
        <View style={[styles.phrase, this.phraseSpacing(content)]} key={`strong-${this.itemNum}`}>
          {this.renderVerseNumber(content)}
          {this.renderCrossReference(content)}
          {this.renderPunctuation(content.leading)}
          <StrongsWord
            key={`${content.content}-${content.strongs}`}
            phrase={content.content}
            strongs={content.strongs}
          />
          {this.renderPunctuation(content.trailing)}
          {this.renderFootnote(content)}
        </View>
      )
    }
    // A phrase without Strong's numbers can hold several words. Each word wraps on its own, with
    // the phrase's leading/trailing punctuation joined to its first/last word.
    const words = content.content.split(' ').filter(Boolean)
    if (!words.length) words.push('')
    words[0] = (content.leading || '') + words[0]
    words[words.length - 1] += content.trailing || ''
    const wordGap = { marginRight: WORD_SPACE * bibleStore.fontScale }
    return (
      <View style={[styles.phrase, this.phraseSpacing(content)]} key={`phrase-${this.itemNum}`}>
        {this.renderVerseNumber(content)}
        {this.renderCrossReference(content)}
        {words.map((word: string, index: number) => (
          <View key={`phrase-${this.itemNum}-${index}`} style={index < words.length - 1 ? wordGap : null}>
            <Text style={bibleStore.scaledFontSize(styles.phraseText)}>{word}</Text>
          </View>
        ))}
        {this.renderFootnote(content)}
      </View>
    )
  }

  renderFlatlistItem = ({ item, index }) => {
    return this.renderItem(item, index)
  }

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
// the gap between words at the default text size; scaled with the font size setting
const WORD_SPACE = 6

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
  chapterButton: {
    position: 'absolute',
  },
  phrase: { flexDirection: 'row', ...getDebugStyles() },
  phraseText: {
    fontFamily: FontFamily.CARDO,
    fontSize: FontSize.MEDIUM,
    marginBottom: Margin.EXTRA_SMALL,
  },
  paragraph: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  section: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: Margin.SMALL,
    ...getDebugStyles(),
  },
  title: {
    fontFamily: FontFamily.OPEN_SANS_SEMIBOLD,
    fontSize: FontSize.MEDIUM * 0.8,
    marginBottom: Margin.SMALL,
    width: Dimensions.get('window').width - Margin.LARGE * 2,
    ...getDebugStyles(),
  },
  verseNumber: {
    fontSize: FontSize.EXTRA_SMALL,
    fontFamily: FontFamily.OPEN_SANS_SEMIBOLD,
    marginRight: 3,
    marginTop: -2,
    ...getDebugStyles(),
  },
  footer: {
    flex: 1,
    margin: Margin.LARGE,
    marginBottom: Margin.LARGE * 2,
  },
})

export default observer(HomeScreen)
