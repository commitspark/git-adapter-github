import { AxiosCacheInstance } from 'axios-cache-interceptor'
import { AxiosError, AxiosResponse } from 'axios'
import { ErrorCode, GitAdapterError } from '@commitspark/git-adapter'
import {
  createCommit,
  getLatestCommitHash,
  getSchema,
} from '../../src/github-adapter'
import { getEntryContent } from '../../src/github-api/get-entry-content'
import { getFileHashes } from '../../src/github-api/get-file-hashes'
import { GitHubRepositoryOptions } from '../../src'

describe('Error mapping', () => {
  const mockOptions: GitHubRepositoryOptions = {
    repositoryOwner: 'test-owner',
    repositoryName: 'test-repo',
    accessToken: 'test-token',
  }

  let mockAxiosInstance: jest.Mocked<AxiosCacheInstance>

  beforeEach(() => {
    mockAxiosInstance = {
      post: jest.fn(),
      get: jest.fn(),
    } as unknown as jest.Mocked<AxiosCacheInstance>
  })

  describe('getEntryContent', () => {
    it('should throw GitAdapterError with NOT_FOUND when axios throws 404', async () => {
      const axiosError = new AxiosError('Not Found')
      axiosError.response = {
        status: 404,
        data: { message: 'Repository not found' },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockRejectedValue(axiosError)

      await expect(
        getEntryContent(mockOptions, mockAxiosInstance, 'abc123', ['file.txt']),
      ).rejects.toThrow(
        new GitAdapterError(ErrorCode.NOT_FOUND, 'Repository not found'),
      )
    })

    it('should throw GitAdapterError with NOT_FOUND when GraphQL returns NOT_FOUND error', async () => {
      const graphqlResponse: AxiosResponse = {
        data: {
          errors: [
            {
              type: 'NOT_FOUND',
              message: 'Resource not found',
            },
          ],
        },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockResolvedValue(graphqlResponse)

      await expect(
        getEntryContent(mockOptions, mockAxiosInstance, 'abc123', ['file.txt']),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.NOT_FOUND,
          JSON.stringify(graphqlResponse.data.errors),
        ),
      )
    })
  })

  describe('getSchema', () => {
    it('should throw GitAdapterError with FORBIDDEN when axios returns 403', async () => {
      const axiosError = new AxiosError('Forbidden')
      axiosError.response = {
        status: 403,
        data: { message: 'Access forbidden' },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockRejectedValue(axiosError)

      await expect(
        getSchema(mockOptions, mockAxiosInstance, 'abc123'),
      ).rejects.toThrow(
        new GitAdapterError(ErrorCode.FORBIDDEN, 'Access forbidden'),
      )
    })

    it('should throw GitAdapterError with FORBIDDEN when GraphQL returns FORBIDDEN error', async () => {
      const graphqlResponse: AxiosResponse = {
        data: {
          errors: [
            {
              type: 'FORBIDDEN',
              message: 'Access denied',
            },
          ],
        },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockResolvedValue(graphqlResponse)

      await expect(
        getSchema(mockOptions, mockAxiosInstance, 'abc123'),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.FORBIDDEN,
          JSON.stringify(graphqlResponse.data.errors),
        ),
      )
    })

    it.each([
      [
        'an unknown commit',
        { commit: null, object: null },
        ErrorCode.NOT_FOUND,
      ],
      [
        'a hash of an object that is no commit',
        { commit: {}, object: { text: 'schema' } },
        ErrorCode.NOT_FOUND,
      ],
      [
        'a missing schema file',
        { commit: { oid: 'abc123' }, object: null },
        ErrorCode.BAD_REPOSITORY_DATA,
      ],
    ])(
      'should report %s with code %s',
      async (_description, repository, code) => {
        mockAxiosInstance.post.mockResolvedValue({
          data: { data: { repository } },
        } as Partial<AxiosResponse> as AxiosResponse)

        await expect(
          getSchema(mockOptions, mockAxiosInstance, 'abc123'),
        ).rejects.toMatchObject({ code })
      },
    )

    it('should return an empty schema file as empty schema', async () => {
      mockAxiosInstance.post.mockResolvedValue({
        data: {
          data: {
            repository: { commit: { oid: 'abc123' }, object: { text: '' } },
          },
        },
      } as Partial<AxiosResponse> as AxiosResponse)

      await expect(
        getSchema(mockOptions, mockAxiosInstance, 'abc123'),
      ).resolves.toBe('')
    })
  })

  describe('getLatestCommitHash', () => {
    it.each([
      [
        'a branch',
        { ref: { target: { oid: 'branch-commit' } }, object: null },
        'branch-commit',
      ],
      [
        'an annotated tag',
        { ref: { target: { target: { oid: 'tagged-commit' } } }, object: {} },
        'tagged-commit',
      ],
      ['a commit hash', { ref: null, object: { oid: 'abc123' } }, 'abc123'],
    ])(
      'should return the commit hash of %s',
      async (_description, repository, expectedCommitHash) => {
        mockAxiosInstance.post.mockResolvedValue({
          data: { data: { repository: repository } },
        } as Partial<AxiosResponse> as AxiosResponse)

        await expect(
          getLatestCommitHash(mockOptions, mockAxiosInstance, 'ref'),
        ).resolves.toEqual(expectedCommitHash)
      },
    )

    it('should throw GitAdapterError with NOT_FOUND when the ref does not lead to a commit', async () => {
      // e.g. an expression for a tree, of which only commits are selected
      mockAxiosInstance.post.mockResolvedValue({
        data: { data: { repository: { ref: null, object: {} } } },
      } as Partial<AxiosResponse> as AxiosResponse)

      await expect(
        getLatestCommitHash(mockOptions, mockAxiosInstance, 'main:path'),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
    })

    it('should resolve a name used by both a branch and a tag to the branch', async () => {
      mockAxiosInstance.post.mockResolvedValue({
        data: {
          data: {
            repository: {
              branch: { target: { oid: 'branch-commit' } },
              ref: { target: { oid: 'tag-commit' } },
              object: { oid: 'tag-commit' },
            },
          },
        },
      } as Partial<AxiosResponse> as AxiosResponse)

      await expect(
        getLatestCommitHash(mockOptions, mockAxiosInstance, 'same'),
      ).resolves.toEqual('branch-commit')
      const request = mockAxiosInstance.post.mock.calls[0][1] as {
        variables: Record<string, string>
      }
      expect(request.variables).toMatchObject({
        ref: 'same',
        branchRef: 'refs/heads/same',
      })
    })

    it('should throw GitAdapterError with UNAUTHORIZED when axios returns 401', async () => {
      const axiosError = new AxiosError('Unauthorized')
      axiosError.response = {
        status: 401,
        data: { message: 'Invalid credentials' },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockRejectedValue(axiosError)

      await expect(
        getLatestCommitHash(mockOptions, mockAxiosInstance, 'main'),
      ).rejects.toThrow(
        new GitAdapterError(ErrorCode.UNAUTHORIZED, 'Invalid credentials'),
      )
    })

    it('should throw GitAdapterError with TOO_MANY_REQUESTS when GraphQL returns RATE_LIMITED error', async () => {
      const graphqlResponse: AxiosResponse = {
        data: {
          errors: [
            {
              type: 'RATE_LIMITED',
              message: 'Rate limit exceeded',
            },
          ],
        },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockResolvedValue(graphqlResponse)

      await expect(
        getLatestCommitHash(mockOptions, mockAxiosInstance, 'main'),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.TOO_MANY_REQUESTS,
          JSON.stringify(graphqlResponse.data.errors),
        ),
      )
    })
  })

  describe('createCommit', () => {
    const mockCommitDraft = {
      ref: 'main',
      message: 'Test commit',
      parentSha: 'parent123',
      entries: [],
    }

    it('should throw GitAdapterError with CONFLICT when axios returns 409', async () => {
      const axiosError = new AxiosError('Conflict')
      axiosError.response = {
        status: 409,
        data: { message: 'Merge conflict detected' },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockRejectedValue(axiosError)

      await expect(
        createCommit(mockOptions, mockAxiosInstance, mockCommitDraft),
      ).rejects.toThrow(
        new GitAdapterError(ErrorCode.CONFLICT, 'Merge conflict detected'),
      )
    })

    it('should pass the parent commit as expected head of the branch', async () => {
      mockAxiosInstance.post.mockResolvedValue({
        data: { data: { commitCreate: { commit: { oid: 'new123' } } } },
      } as Partial<AxiosResponse> as AxiosResponse)

      await expect(
        createCommit(mockOptions, mockAxiosInstance, mockCommitDraft),
      ).resolves.toEqual({ commitHash: 'new123' })
      const request = mockAxiosInstance.post.mock.calls[0][1] as {
        query: string
        variables: { precedingCommitSha: string }
      }
      expect(request.query).toContain('expectedHeadOid: $precedingCommitSha')
      expect(request.variables.precedingCommitSha).toEqual('parent123')
    })

    it.each([
      ['without body', undefined, null],
      [
        'with body',
        'Change details\n\nMore details',
        'Change details\n\nMore details',
      ],
    ])(
      'should pass message and body of a commit draft %s as headline and body',
      async (_description, body, expectedBody) => {
        mockAxiosInstance.post.mockResolvedValue({
          data: { data: { commitCreate: { commit: { oid: 'new123' } } } },
        } as Partial<AxiosResponse> as AxiosResponse)

        await createCommit(mockOptions, mockAxiosInstance, {
          ...mockCommitDraft,
          body,
        })
        const request = mockAxiosInstance.post.mock.calls[0][1] as {
          query: string
          variables: { commitHeadline: string; commitBody: string | null }
        }
        expect(request.query).toContain('headline: $commitHeadline')
        expect(request.query).toContain('body: $commitBody')
        expect(request.variables.commitHeadline).toEqual('Test commit')
        expect(request.variables.commitBody).toEqual(expectedBody)
      },
    )

    it.each([
      [
        'without body',
        undefined,
        'Co-authored-by: Jane Doe <jane@example.com>',
      ],
      [
        'with body',
        'Change details',
        'Change details\n\nCo-authored-by: Jane Doe <jane@example.com>',
      ],
    ])(
      'should add the author of a commit draft %s as co-author trailer to the body',
      async (_description, body, expectedBody) => {
        mockAxiosInstance.post.mockResolvedValue({
          data: { data: { commitCreate: { commit: { oid: 'new123' } } } },
        } as Partial<AxiosResponse> as AxiosResponse)

        await createCommit(mockOptions, mockAxiosInstance, {
          ...mockCommitDraft,
          body,
          author: { name: 'Jane Doe', email: 'jane@example.com' },
        })
        const request = mockAxiosInstance.post.mock.calls[0][1] as {
          variables: { commitHeadline: string; commitBody: string | null }
        }
        expect(request.variables.commitHeadline).toEqual('Test commit')
        expect(request.variables.commitBody).toEqual(expectedBody)
      },
    )

    it('should throw GitAdapterError with BAD_REQUEST without calling GitHub for an invalid author', async () => {
      await expect(
        createCommit(mockOptions, mockAxiosInstance, {
          ...mockCommitDraft,
          author: { name: 'Jane\nCo-authored-by: X', email: 'x@example.com' },
        }),
      ).rejects.toMatchObject({ code: ErrorCode.BAD_REQUEST })
      expect(mockAxiosInstance.post).not.toHaveBeenCalled()
    })

    it('should write the schema of a commit draft to the schema file', async () => {
      mockAxiosInstance.post.mockResolvedValue({
        data: { data: { commitCreate: { commit: { oid: 'new123' } } } },
      } as Partial<AxiosResponse> as AxiosResponse)

      await createCommit(mockOptions, mockAxiosInstance, {
        ...mockCommitDraft,
        schema: 'type Query { a: String }',
      })
      const request = mockAxiosInstance.post.mock.calls[0][1] as {
        variables: { additions: { path: string; contents: string }[] }
      }
      expect(request.variables.additions).toEqual([
        {
          path: 'commitspark/schema/schema.graphql',
          contents: Buffer.from('type Query { a: String }').toString('base64'),
        },
      ])
    })

    it('should not write the schema file if a commit draft has no schema', async () => {
      mockAxiosInstance.post.mockResolvedValue({
        data: { data: { commitCreate: { commit: { oid: 'new123' } } } },
      } as Partial<AxiosResponse> as AxiosResponse)

      await createCommit(mockOptions, mockAxiosInstance, mockCommitDraft)
      const request = mockAxiosInstance.post.mock.calls[0][1] as {
        variables: { additions: unknown[] }
      }
      expect(request.variables.additions).toEqual([])
    })

    it('should throw GitAdapterError with INTERNAL_ERROR when GitHub returns no commit', async () => {
      mockAxiosInstance.post.mockResolvedValue({
        data: { data: { commitCreate: null } },
      } as Partial<AxiosResponse> as AxiosResponse)

      await expect(
        createCommit(mockOptions, mockAxiosInstance, mockCommitDraft),
      ).rejects.toMatchObject({ code: ErrorCode.INTERNAL_ERROR })
    })

    it('should throw GitAdapterError with CONFLICT when GraphQL returns STALE_DATA error', async () => {
      const graphqlResponse: AxiosResponse = {
        data: {
          errors: [
            {
              type: 'STALE_DATA',
              message: 'The expected head OID does not match',
            },
          ],
        },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.post.mockResolvedValue(graphqlResponse)

      await expect(
        createCommit(mockOptions, mockAxiosInstance, mockCommitDraft),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.CONFLICT,
          JSON.stringify(graphqlResponse.data.errors),
        ),
      )
    })
  })

  describe('getFileHashes', () => {
    it('should throw GitAdapterError with NOT_FOUND when axios returns 404', async () => {
      const axiosError = new AxiosError('Not Found')
      axiosError.response = {
        status: 404,
        data: { message: 'Repository not found' },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.get.mockRejectedValue(axiosError)

      await expect(
        getFileHashes(mockOptions, mockAxiosInstance, 'abc123'),
      ).rejects.toThrow(
        new GitAdapterError(ErrorCode.NOT_FOUND, 'Repository not found'),
      )
    })

    it('should throw GitAdapterError with NOT_FOUND when the SHA identifies no commit', async () => {
      const axiosError = new AxiosError('Unprocessable Entity')
      axiosError.response = {
        status: 422,
        data: {
          message:
            'Invalid object requested. SHA must identify a commit or a tree.',
        },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.get.mockRejectedValue(axiosError)

      await expect(
        getFileHashes(mockOptions, mockAxiosInstance, 'abc123'),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.NOT_FOUND,
          'Commit "abc123" not found in Git repository "test-owner/test-repo"',
        ),
      )
    })

    it('should throw GitAdapterError with INTERNAL_ERROR when response is undefined', async () => {
      // Simulate axios.get resolving to undefined (no throw, but no response)
      mockAxiosInstance.get.mockResolvedValue(
        undefined as unknown as AxiosResponse,
      )

      await expect(
        getFileHashes(mockOptions, mockAxiosInstance, 'abc123'),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.INTERNAL_ERROR,
          'Failed to fetch repository file list.',
        ),
      )
    })

    it('should throw GitAdapterError with INTERNAL_ERROR when API indicates truncated tree', async () => {
      const truncatedResponse = {
        data: {
          truncated: true,
          tree: [],
        },
      } as Partial<AxiosResponse> as AxiosResponse

      mockAxiosInstance.get.mockResolvedValue(truncatedResponse)

      await expect(
        getFileHashes(mockOptions, mockAxiosInstance, 'abc123'),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.INTERNAL_ERROR,
          'Too many files in repository.',
        ),
      )
    })
  })
})
