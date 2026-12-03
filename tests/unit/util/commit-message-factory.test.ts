import { CommitDraft } from '@commitspark/git-adapter'
import { createCommitMessage } from '../../../src/util/commit-message-factory'

describe('createCommitMessage', () => {
  const draft = (
    body?: string,
    author?: CommitDraft['author'],
  ): CommitDraft => ({
    ref: 'main',
    parentSha: 'parent123',
    message: 'Change entry',
    body,
    author,
    entries: [],
  })
  const author = { name: 'Jane Doe', email: 'jane@example.com' }

  it.each([
    ['without body', undefined, null],
    ['with body', 'Details\n\nMore details', 'Details\n\nMore details'],
  ])(
    'should use message and body of a draft %s without author as headline and body',
    (_description, body, expectedBody) => {
      expect(createCommitMessage(draft(body))).toEqual({
        headline: 'Change entry',
        body: expectedBody,
      })
    },
  )

  it.each([
    ['without body', undefined, 'Co-authored-by: Jane Doe <jane@example.com>'],
    ['with empty body', '', 'Co-authored-by: Jane Doe <jane@example.com>'],
    [
      'with body',
      'Details',
      'Details\n\nCo-authored-by: Jane Doe <jane@example.com>',
    ],
    [
      'with body ending with a trailer',
      'Details\n\nSigned-off-by: X <x@example.com>',
      'Details\n\nSigned-off-by: X <x@example.com>\n\nCo-authored-by: Jane Doe <jane@example.com>',
    ],
  ])(
    'should append the author of a draft %s as separate last paragraph with a co-author trailer',
    (_description, body, expectedBody) => {
      expect(createCommitMessage(draft(body, author))).toEqual({
        headline: 'Change entry',
        body: expectedBody,
      })
    },
  )
})
