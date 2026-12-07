import { GitAdapter, CommitDraft } from '@commitspark/git-adapter'
import {
  createCommit,
  getEntriesByIds,
  getEntryHashes,
  getLatestCommitHash,
  getSchema,
} from './github-adapter.ts'

export interface GitHubRepositoryOptions {
  repositoryOwner: string
  repositoryName: string
  accessToken: string
  pathSchemaFile?: string
  pathEntryFolder?: string
}

export function createAdapter(
  gitRepositoryOptions: GitHubRepositoryOptions,
): GitAdapter {
  return {
    getEntryHashes: (commitHash: string) =>
      getEntryHashes(gitRepositoryOptions, commitHash),
    getEntriesByIds: (commitHash: string, ids: string[]) =>
      getEntriesByIds(gitRepositoryOptions, commitHash, ids),
    getSchema: (commitHash: string) =>
      getSchema(gitRepositoryOptions, commitHash),
    getLatestCommitHash: (ref: string) =>
      getLatestCommitHash(gitRepositoryOptions, ref),
    createCommit: (commitDraft: CommitDraft) =>
      createCommit(gitRepositoryOptions, commitDraft),
  }
}
