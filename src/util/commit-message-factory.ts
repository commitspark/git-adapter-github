import { CommitDraft } from '@commitspark/git-adapter'

/**
 * Creates the commit message for GitHub's `createCommitOnBranch` mutation from a commit draft. The mutation cannot set
 * the author of a commit, so the author of the draft is appended to the body as a `Co-authored-by` trailer, which
 * GitHub shows as co-author of the commit. The trailer is a separate last paragraph, as required by the adapter
 * contract.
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
