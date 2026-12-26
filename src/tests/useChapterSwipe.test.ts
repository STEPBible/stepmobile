import { isHorizontalDrag, swipeDirection } from '../useChapterSwipe'

describe('chapter swipe', () => {
  test('only claims clearly sideways drags', () => {
    expect(isHorizontalDrag({ dx: -40, dy: 5, vx: 0 })).toBe(true)
    expect(isHorizontalDrag({ dx: 10, dy: 0, vx: 0 })).toBe(false)
    expect(isHorizontalDrag({ dx: 40, dy: 30, vx: 0 })).toBe(false)
  })

  test('turns to the next chapter leftwards and the previous one rightwards', () => {
    expect(swipeDirection({ dx: -120, dy: 0, vx: 0 })).toBe('next')
    expect(swipeDirection({ dx: 120, dy: 0, vx: 0 })).toBe('previous')
  })

  test('accepts a short flick but not a short slow drag', () => {
    expect(swipeDirection({ dx: -40, dy: 0, vx: -1 })).toBe('next')
    expect(swipeDirection({ dx: -40, dy: 0, vx: -0.1 })).toBeUndefined()
  })

  test('ignores a flick back against the drag', () => {
    expect(swipeDirection({ dx: -40, dy: 0, vx: 1 })).toBeUndefined()
  })
})
