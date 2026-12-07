import { GitHubRepositoryOptions } from '../index.ts'
import { ErrorCode, GitAdapterError } from '@commitspark/git-adapter'
import { getPathEntryFolder } from '../util/path-factory.ts'
import { handleHttpErrors } from '../errors.ts'
import { GITHUB_REST_API_URL } from '../types.ts'
import { sendRequest } from './github-request.ts'

// symbolic links are stored as blobs, but are not files
const SYMBOLIC_LINK_MODE = '120000'

interface FileHash {
  path: string
  hash: string
}

export const getFileHashes = async (
  gitRepositoryOptions: GitHubRepositoryOptions,
  treeSha: string,
): Promise<FileHash[]> => {
  const pathEntryFolder = getPathEntryFolder(gitRepositoryOptions)
  const { repositoryOwner, repositoryName } = gitRepositoryOptions

  // hard limit of 100,000 entries and 7MB response size; see https://docs.github.com/en/rest/git/trees?apiVersion=2022-11-28#get-a-tree
  const restApiUrl =
    GITHUB_REST_API_URL +
    `/repos/${repositoryOwner}/${repositoryName}/git/trees/${treeSha}?recursive=1`

  const response = await sendRequest(gitRepositoryOptions, restApiUrl, {
    method: 'GET',
    headers: { accept: 'application/vnd.github+json' },
    timeoutMilliseconds: 30000,
  })
  // GitHub responds with 422 if the SHA identifies no commit or tree
  if (response.status === 422) {
    throw new GitAdapterError(
      ErrorCode.NOT_FOUND,
      `Commit "${treeSha}" not found in Git repository "${repositoryOwner}/${repositoryName}"`,
    )
  }
  if (!response.ok) {
    handleHttpErrors(response.status, response.body)
  }

  const data = response.body as GitHubTreeResponse

  if (data.truncated) {
    throw new GitAdapterError(
      ErrorCode.INTERNAL_ERROR,
      `Too many files in repository.`,
    )
  }

  return data.tree
    .filter(
      (entry) =>
        entry.type === 'blob' &&
        entry.mode !== SYMBOLIC_LINK_MODE &&
        entry.path.startsWith(pathEntryFolder),
    )
    .map((entry) => ({ path: entry.path, hash: entry.sha }))
}

interface GitHubTreeResponse {
  tree: GitHubTreeEntry[]
  truncated: boolean
}

interface GitHubTreeEntry {
  path: string
  mode: string
  type: 'blob' | 'tree' | 'commit'
  sha: string
}
