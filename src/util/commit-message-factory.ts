import { CommitDraft } from '@commitspark/git-adapter'

/**
 * Creates headline and body for GitHub's `createCommitOnBranch` mutation, appending the author as `Co-authored-by`
 * trailer.
 */
export function createCommitMessage(commitDraft: CommitDraft): {
  headline: string
  body: string | null
} {
  const headline = commitDraft.message
  if (commitDraft.author === undefined) {
    return { headline, body: commitDraft.body ?? null }
  }
  const trailer = `Co-authored-by: ${commitDraft.author.name} <${commitDraft.author.email}>`
  const body =
    commitDraft.body === undefined || commitDraft.body === ''
      ? trailer
      : `${commitDraft.body}\n\n${trailer}`
  return { headline, body }
}
