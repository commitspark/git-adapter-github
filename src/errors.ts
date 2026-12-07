import { ErrorCode, GitAdapterError } from '@commitspark/git-adapter'
import type { ResponseBody } from './github-api/github-request.ts'

export const handleHttpErrors = (status: number, body: ResponseBody): never => {
  const message = body?.message || `GitHub request failed with status ${status}`

  switch (status) {
    case 400:
      throw new GitAdapterError(ErrorCode.BAD_REQUEST, message)
    case 401:
      throw new GitAdapterError(ErrorCode.UNAUTHORIZED, message)
    case 403:
      throw new GitAdapterError(ErrorCode.FORBIDDEN, message)
    case 404:
      throw new GitAdapterError(ErrorCode.NOT_FOUND, message)
    case 409:
      throw new GitAdapterError(ErrorCode.CONFLICT, message)
    case 429:
      throw new GitAdapterError(ErrorCode.TOO_MANY_REQUESTS, message)
    default:
      throw new GitAdapterError(ErrorCode.INTERNAL_ERROR, message)
  }
}

export const handleGraphQLErrors = (body: ResponseBody): void => {
  if (body.errors) {
    const errors = body.errors
    const errorMessage = JSON.stringify(errors)
    const errorType: string | undefined = errors[0]?.type

    // GitHub error types are not documented, and documentation is not planned,
    // see https://github.com/github/docs/issues/22607
    // Error type values below have been discovered through manual testing
    if (errorType === 'NOT_FOUND') {
      throw new GitAdapterError(ErrorCode.NOT_FOUND, errorMessage)
    } else if (errorType === 'RATE_LIMITED') {
      throw new GitAdapterError(ErrorCode.TOO_MANY_REQUESTS, errorMessage)
    } else if (errorType === 'FORBIDDEN') {
      throw new GitAdapterError(ErrorCode.FORBIDDEN, errorMessage)
    } else if (errorType === 'STALE_DATA') {
      throw new GitAdapterError(ErrorCode.CONFLICT, errorMessage)
    } else {
      throw new GitAdapterError(ErrorCode.INTERNAL_ERROR, errorMessage)
    }
  }
}
