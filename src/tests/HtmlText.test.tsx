import { render, screen } from '@testing-library/react-native'
import React from 'react'

import HtmlText, { parseSimpleHtml } from '../HtmlText'

const plain = (html: string) =>
  parseSimpleHtml(html)
    .map((run) => run.text)
    .join('')

describe('parseSimpleHtml', () => {
  it('marks bold and italic text, including when nested', () => {
    expect(parseSimpleHtml('a <b>bold <i>both</i></b> <em>slanted</em>')).toEqual([
      { text: 'a ', bold: false, italic: false },
      { text: 'bold ', bold: true, italic: false },
      { text: 'both', bold: true, italic: true },
      { text: ' ', bold: false, italic: false },
      { text: 'slanted', bold: false, italic: true },
    ])
  })

  it('turns every form of line break into a newline', () => {
    expect(plain('one<br>two<br/>three<br />four')).toBe('one\ntwo\nthree\nfour')
  })

  it('drops other tags but keeps their text', () => {
    expect(plain('see <span attr="2Co.11.9">2Cor. 11:9</span>')).toBe('see 2Cor. 11:9')
  })

  it('decodes named and numeric entities, and leaves unknown ones alone', () => {
    expect(plain('&lt;&amp;&gt; &#39;&#x3b1;&apos; &bogus;')).toBe("<&> 'α' &bogus;")
  })

  it('is not left bold by an unmatched closing tag', () => {
    expect(parseSimpleHtml('</b>a<b>b</b>c').map((run) => run.bold)).toEqual([false, true, false])
  })

  it('returns nothing for an empty definition', () => {
    expect(parseSimpleHtml('')).toEqual([])
  })
})

it('renders formatted text', async () => {
  await render(<HtmlText html="a <b>written</b> <i>roll</i>" />)
  expect(screen.getByText('a written roll')).toBeOnTheScreen()
  expect(screen.getByText('written')).toHaveStyle({ fontWeight: 'bold' })
  expect(screen.getByText('roll')).toHaveStyle({ fontStyle: 'italic' })
})
