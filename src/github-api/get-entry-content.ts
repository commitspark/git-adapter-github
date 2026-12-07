import { GitHubRepositoryOptions } from '../index.ts'
import { ErrorCode, GitAdapterError } from '@commitspark/git-adapter'
import {
  COMMIT_ALIAS,
  createBlobsContentByFilePathsQuery,
} from './graphql-query-factory.ts'
import { QUERY_BATCH_SIZE } from '../types.ts'
import { postGraphQL, ResponseBody } from './github-request.ts'

export const getEntryContent = async (
  gitRepositoryOptions: GitHubRepositoryOptions,
  commitHash: string,
  filePaths: string[],
): Promise<Map<string, string>> => {
  const filePathsContentMap = new Map<string, string>()

  const { queries, queryFilenameAliasMap } = createBlobsContentByFilePathsQuery(
    filePaths,
    commitHash,
    QUERY_BATCH_SIZE,
  )

  const requestPromises = []
  for (const contentQuery of queries) {
    requestPromises.push(
      postGraphQL(
        gitRepositoryOptions,
        contentQuery,
        {
          repositoryOwner: gitRepositoryOptions.repositoryOwner,
          repositoryName: gitRepositoryOptions.repositoryName,
        },
        30000,
      ).then((contentResponse) =>
        processContentResponse(
          filePathsContentMap,
          queryFilenameAliasMap,
          contentResponse,
          commitHash,
        ),
      ),
    )
  }
  await Promise.all(requestPromises)

  return filePathsContentMap
}

const processContentResponse = (
  filePathsContentMap: Map<string, string>,
  queryFilenameAliasMap: Map<string, string>,
  contentResponse: ResponseBody,
  commitHash: string,
): void => {
  const { [COMMIT_ALIAS]: commit, ...filesResponseData } = contentResponse.data
    .repository as Record<string, { text?: string; oid?: string } | null>
  // an object that is no commit, e.g. a tree, yields an empty object without `oid`
  if (!commit?.oid) {
    throw new GitAdapterError(
      ErrorCode.NOT_FOUND,
      `Commit "${commitHash}" not found`,
    )
  }

  for (const [queryAlias, fileObject] of Object.entries(filesResponseData)) {
    if (fileObject?.text === undefined) {
      // requested file does not exist at this commit, or its path is a folder
      continue
    }
    filePathsContentMap.set(
      queryFilenameAliasMap.get(queryAlias) as string, // we assume we received only those files we know about
      fileObject.text,
    )
  }
}
