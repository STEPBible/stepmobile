import React from 'react'
import { MaterialIcons } from '@expo/vector-icons'
import { IBibleSearchResult } from '@bible-engine/core'
import { ifIphoneX, ifAndroid, ifIOS } from './utils'
import { IconButton, TouchableRipple } from 'react-native-paper'
import {
  BackHandler,
  StyleSheet,
  TextInput,
  View,
  Dimensions,
  Keyboard,
  FlatList,
  Image,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { observer } from 'mobx-react'

import { Margin, FontSize, FontFamily, Color } from './Constants'
import bibleStore from './BibleStore'
import Text from './Text'

const DEVICE_WIDTH = Dimensions.get('window').width
const DEVICE_HEIGHT = Dimensions.get('window').height

class SearchScreen extends React.Component<any, any> {
  static navigationOptions = {
    headerShown: false,
  }
  state = {
    searchInputText: '',
    verseSearchResults: [],
  }
  textInput: any
  backHandler?: { remove: () => void }
  searchRequest = 0
  searchTimer?: ReturnType<typeof setTimeout>

  async componentDidMount() {
    requestAnimationFrame(() => {
      this.textInput.focus()
    })
    this.backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      this.endSearch()
      return true
    })
  }

  componentWillUnmount() {
    this.backHandler?.remove()
    clearTimeout(this.searchTimer)
  }

  // The input is uncontrolled: feeding `value` back from state lets a busy JS thread overwrite
  // keystrokes the user has already typed. Searching waits for a pause in typing.
  updateSearch = (searchInputText: string) => {
    this.setState({ searchInputText })
    clearTimeout(this.searchTimer)
    this.searchTimer = setTimeout(() => this.runSearch(searchInputText), 200)
  }

  runSearch = (searchInputText: string) => {
    // ignore results of a query that was superseded while it ran
    const request = ++this.searchRequest
    bibleStore
      .search(searchInputText)
      .then((results: IBibleSearchResult[]) => {
        if (request !== this.searchRequest) return
        const verseSearchResults = results.map((result) => {
          const book = bibleStore.books.find((book) => book.number === result.versionBook)
          return {
            reference: `${book?.title || ''} ${result.versionChapter}:${result.versionVerse}`,
            verseContent: result.content.replace(/<\/?b>/g, ''),
            versionChapterNum: result.versionChapter,
            bookOsisId: book?.osisId || bibleStore.bookOsisId,
          }
        })
        this.setState({ verseSearchResults })
      })
      .catch((error) => {
        console.warn('search failed', error)
        // don't leave an earlier query's results under this one
        if (request === this.searchRequest) this.setState({ verseSearchResults: [] })
      })
  }

  endSearch = () => {
    Keyboard.dismiss()
    this.props.navigation.goBack()
  }

  onSearchResultPress = item => {
    bibleStore.updateCurrentBibleReference({
      versionUid: bibleStore.versionUid,
      versionChapterNum: item.versionChapterNum,
      bookOsisId: item.bookOsisId,
    })
    this.endSearch()
  }

  renderSearchResult = ({ item }) => (
    <TouchableRipple
      onPress={() => {
        this.onSearchResultPress(item)
      }}
      underlayColor="#d4d4d4"
    >
      <View style={styles.result}>{this.renderSearchResultContent(item)}</View>
    </TouchableRipple>
  )

  renderSearchResultContent = item => (
    <React.Fragment>
      <MaterialIcons
        style={styles.result__icon}
        name="search"
        size={25}
        color="#9b9b9b"
      />
      <View style={styles.result__content}>
        <Text numberOfLines={2} style={styles.result__content__text}>
          {item.verseContent}
        </Text>
        <Text style={styles.result__content__reference}>{item.reference}</Text>
      </View>
    </React.Fragment>
  )

  onClearTextTap = () => {
    clearTimeout(this.searchTimer)
    this.searchRequest++
    this.textInput?.clear()
    this.setState({
      ...this.state,
      searchInputText: '',
      verseSearchResults: [],
    })
  }

  renderClearIcon = () => {
    if (!this.state.searchInputText.length) {
      return null
    }
    return (
      <IconButton
        icon="close"
        iconColor="#888889"
        size={30}
        style={styles.search__input__clear}
        onPress={this.onClearTextTap}
      />
    )
  }

  renderEmptyState = () => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Image
        style={{ width: 100, height: 100, marginTop: Margin.EXTRA_LARGE }}
        source={require('../assets/lightning.png')}
      />
      <Text
        style={{
          fontFamily: FontFamily.OPEN_SANS_BOLD,
          fontSize: FontSize.MEDIUM,
          marginTop: Margin.EXTRA_LARGE,
          textAlign: 'center',
        }}
      >
        Search Anything
      </Text>
    </View>
  )

  render() {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.search}>
          <IconButton
            icon="arrow-left"
            iconColor="#888889"
            size={30}
            style={styles.search__input__icon}
            onPress={this.endSearch}
          />
          <TextInput
            ref={view => {
              this.textInput = view
            }}
            style={Object.assign({},styles.search__input__text,
              {
                color: bibleStore.isDarkTheme ? 'white' : 'black',
              })}
            placeholder={'Search...'}
            placeholderTextColor={'#828282'}
            underlineColorAndroid={'#fff'}
            selectionColor={Color.TYNDALE_BLUE}
            autoCorrect={false}
            autoCapitalize="none"
            onChangeText={this.updateSearch}
          />
          {this.renderClearIcon()}
        </View>
        <View style={styles.results}>
          <FlatList
            data={this.state.verseSearchResults}
            showsVerticalScrollIndicator={false}
            renderItem={this.renderSearchResult}
            ListFooterComponent={<View style={styles.scrollViewBottomBuffer} />}
            ListEmptyComponent={this.renderEmptyState}
            keyExtractor={(item, index) => index.toString()}
          />
        </View>
      </SafeAreaView>
    )
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  search: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    maxHeight: 50,
    marginTop: 8,
    zIndex: 2,
    borderBottomWidth: 0.5,
    borderBottomColor: '#ddd',
  },
  search__input: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'orange',
    height: ifAndroid(54, 60),
    marginTop: ifIOS(ifIphoneX(20, -10), ifAndroid(-10, 12)),
  },
  search__input__icon: {
    marginLeft: Margin.MEDIUM,
    width: 30,
    height: 30,
  },
  search__input__clear: {
    marginRight: Margin.MEDIUM,
    width: 30,
    height: 30,
  },
  search__input__text: {
    flex: 1,
    fontSize: FontSize.SMALL,
    height: '100%',
    marginLeft: Margin.SMALL,
    zIndex: 3,
  },
  scrollViewBottomBuffer: {
    height: DEVICE_HEIGHT / 1.5,
  },
  results: {
    flex: 1,
    width: DEVICE_WIDTH,
    zIndex: 1,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: Margin.MEDIUM,
    marginBottom: Margin.MEDIUM / 2,
    marginTop: Margin.MEDIUM / 2,
    marginLeft: Margin.MEDIUM,
    borderRadius: 2,
  },
  result__icon: {
    marginRight: Margin.MEDIUM + Margin.EXTRA_SMALL,
  },
  result__content: {
    flex: 1,
  },
  result__content__text: {
    flex: 3,
    fontFamily: FontFamily.OPEN_SANS,
    fontSize: FontSize.SMALL,
  },
  result__content__reference: {
    flex: 1,
    color: '#898989',
    fontFamily: FontFamily.OPEN_SANS,
    fontSize: FontSize.EXTRA_SMALL,
    marginTop: 3,
  },
})

export default observer(SearchScreen)
