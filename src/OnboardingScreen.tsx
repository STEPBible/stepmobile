import React from 'react'
import {
  Dimensions,
  Image,
  LayoutAnimation,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  View,
} from 'react-native'
import { TouchableRipple } from 'react-native-paper'
import { observer } from 'mobx-react'
import { SafeAreaView } from 'react-native-safe-area-context'

import { FontFamily, Color, FontSize, Margin } from './Constants'
import Text from './Text'

const DEVICE_WIDTH = Dimensions.get('window').width

class OnboardingScreen extends React.Component<any, any> {
  static navigationOptions = {
    headerShown: false,
  }
  scrollView: any = null

  onboardingContent = [
    {
      image: require('../assets/light-bulb.png'),
      title: 'Discover',
      body: `The Greek and Hebrew\nof the Bible`,
      button: 'NEXT',
    },
    {
      image: require('../assets/hand-transparent.png'),
      title: 'Tap Any Underlined Word',
      body: `To unlock the original meaning`,
      button: 'GET STARTED',
    },
  ]

  state = {
    ready: false,
    activeIndex: 0,
  }

  constructor(props) {
    super(props)
    setTimeout(() => {
      const animation = LayoutAnimation.create(150, 'easeInEaseOut', 'opacity')
      LayoutAnimation.configureNext(animation)
      this.setState({ ...this.state, ready: true })
    }, 100)
  }

  onPressNext = () => {
    const isAtEnd = this.state.activeIndex === this.onboardingContent.length - 1
    if (isAtEnd) {
      this.props.navigation.navigate('OfflineLoading')
      return
    }
    const nextIndex = Math.min(this.state.activeIndex + 1, this.onboardingContent.length - 1)
    this.scrollView?.scrollTo({ x: nextIndex * DEVICE_WIDTH, animated: true })
    this.setState({ ...this.state, activeIndex: nextIndex })
  }

  onMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const activeIndex = Math.round(event.nativeEvent.contentOffset.x / DEVICE_WIDTH)
    this.setState({ ...this.state, activeIndex })
  }

  render() {
    if (this.state.ready === false) {
      return <View />
    }
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          <ScrollView
            ref={(view) => {
              this.scrollView = view
            }}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={this.onMomentumScrollEnd}
            style={{ flex: 1 }}
          >
            {this.onboardingContent.map((item, index) => (
              <View key={index} style={{ width: DEVICE_WIDTH }}>
                {this.renderItem({ item })}
              </View>
            ))}
          </ScrollView>
          <View style={{ flex: 0.3 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'center', paddingVertical: 24 }}>
              {this.onboardingContent.map((_, index) => (
                <View
                  key={index}
                  style={{
                    height: 10,
                    width: 10,
                    borderRadius: 5,
                    marginHorizontal: 6,
                    backgroundColor:
                      index === this.state.activeIndex ? Color.TYNDALE_BLUE : '#C4C4C4',
                  }}
                />
              ))}
            </View>
            <TouchableRipple
              onPress={this.onPressNext}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: Color.TYNDALE_BLUE,
                minHeight: 42,
                maxHeight: 42,
                borderRadius: 4,
                marginLeft: Margin.MEDIUM,
                marginRight: Margin.MEDIUM,
              }}
            >
              <Text
                style={{
                  color: 'white',
                  fontFamily: FontFamily.OPEN_SANS_BOLD,
                  fontSize: FontSize.SMALL,
                }}
              >
                {this.onboardingContent[this.state.activeIndex].button}
              </Text>
            </TouchableRipple>
          </View>
        </View>
      </SafeAreaView>
    )
  }
  renderItem({ item }: { item: { image: any; title: string; body: string } }) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Image style={{ width: 100, height: 100 }} source={item.image} />
        <Text
          style={{
            fontFamily: FontFamily.OPEN_SANS_BOLD,
            fontSize: FontSize.LARGE,
            marginTop: 58,
          }}
        >
          {item.title}
        </Text>
        <Text
          style={{
            fontFamily: FontFamily.OPEN_SANS,
            fontSize: FontSize.LARGE,
            margin: Margin.LARGE,
            textAlign: 'center',
          }}
        >
          {item.body}
        </Text>
      </View>
    )
  }
}

export default observer(OnboardingScreen)
