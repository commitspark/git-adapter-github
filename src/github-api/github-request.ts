import { ErrorCode, GitAdapterError } from '@commitspark/git-adapter'
import { GitHubRepositoryOptions } from '../index.ts'
import { GITHUB_GRAPHQL_API_URL } from '../types.ts'
import { handleGraphQLErrors, handleHttpErrors } from '../errors.ts'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ResponseBody = any

interface GitHubResponse {
  ok: boolean
  status: number
  body: ResponseBody
}

export async function sendRequest(
  gitRepositoryOptions: GitHubRepositoryOptions,
  url: string,
  init: {
    method: 'GET' | 'POST'
    body?: Record<string, unknown>
    headers?: Record<string, string>
    timeoutMilliseconds?: number
  },
): Promise<GitHubResponse> {
  let response: Response
  let body: ResponseBody
  try {
    response = await fetch(url, {
      method: init.method,
      headers: {
        authorization: `Bearer ${gitRepositoryOptions.accessToken}`,
        ...(init.body === undefined
          ? {}
          : { 'content-type': 'application/json' }),
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal:
        init.timeoutMilliseconds === undefined
          ? undefined
          : AbortSignal.timeout(init.timeoutMilliseconds),
    })
    // error responses are not always JSON, e.g. from a proxy
    body = await response.json().catch((error) => {
      if (response.ok) {
        throw error
      }
      return undefined
    })
  } catch (error) {
    throw new GitAdapterError(
      ErrorCode.INTERNAL_ERROR,
      `GitHub request failed: ${(error as Error).message}`,
    )
  }
  return { ok: response.ok, status: response.status, body }
}

/**
 * Sends a query to the GitHub GraphQL API and returns the response body. Failed requests and GraphQL errors are thrown
 * as `GitAdapterError`.
 */
export async function postGraphQL(
  gitRepositoryOptions: GitHubRepositoryOptions,
  query: string,
  variables: Record<string, unknown>,
  timeoutMilliseconds?: number,
): Promise<ResponseBody> {
  const response = await sendRequest(
    gitRepositoryOptions,
    GITHUB_GRAPHQL_API_URL,
    { method: 'POST', body: { query, variables }, timeoutMilliseconds },
  )
  if (!response.ok) {
    handleHttpErrors(response.status, response.body)
  }
  handleGraphQLErrors(response.body)
  return response.body
}
