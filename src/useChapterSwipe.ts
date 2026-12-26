import { useMemo } from 'react'
import { PanResponder } from 'react-native'

/** Sideways travel before a touch counts as a swipe rather than a tap or a scroll. */
const CLAIM_DISTANCE = 20
/** A swipe changes chapter if it travels this far, or is a quick flick. */
const SWIPE_DISTANCE = 72
const FLICK_VELOCITY = 0.5

interface Movement {
  dx: number
  dy: number
  vx: number
}

/** Clearly sideways, so that a slightly slanted vertical scroll is left to the list. */
export const isHorizontalDrag = ({ dx, dy }: Movement) =>
  Math.abs(dx) > CLAIM_DISTANCE && Math.abs(dx) > Math.abs(dy) * 2

/** Which chapter a finished swipe asks for: dragging the page leftwards turns to the next one. */
export function swipeDirection({ dx, vx }: Movement): 'next' | 'previous' | undefined {
  const flicked = Math.abs(vx) > FLICK_VELOCITY && vx * dx > 0
  if (Math.abs(dx) < SWIPE_DISTANCE && !flicked) return undefined
  return dx < 0 ? 'next' : 'previous'
}

/** Touch handlers to spread on the view holding the chapter text. */
export default function useChapterSwipe(onPrevious: () => void, onNext: () => void) {
  return useMemo(
    () =>
      PanResponder.create({
        // capture, so a swipe that starts on a tappable word isn't swallowed by the text
        onMoveShouldSetPanResponderCapture: (event, gesture) =>
          event.nativeEvent.touches.length === 1 && isHorizontalDrag(gesture),
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_event, gesture) => {
          const direction = swipeDirection(gesture)
          if (direction === 'next') onNext()
          if (direction === 'previous') onPrevious()
        },
      }).panHandlers,
    [onPrevious, onNext]
  )
}
