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

  let mockFetch: jest.SpiedFunction<typeof fetch>

  const jsonResponse = (body: unknown, status = 200) =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }) as Response

  const postedBody = (callIndex: number) =>
    JSON.parse(mockFetch.mock.calls[callIndex][1]?.body as string) as unknown

  beforeEach(() => {
    mockFetch = jest.spyOn(globalThis, 'fetch')
  })

  afterEach(() => {
    mockFetch.mockRestore()
  })

  describe('getEntryContent', () => {
    it('should throw GitAdapterError with NOT_FOUND when GitHub responds with status 404', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ message: 'Repository not found' }, 404),
      )

      await expect(
        getEntryContent(mockOptions, 'abc123', ['file.txt']),
      ).rejects.toThrow(
        new GitAdapterError(ErrorCode.NOT_FOUND, 'Repository not found'),
      )
    })

    it('should throw GitAdapterError with NOT_FOUND when GraphQL returns NOT_FOUND error', async () => {
      const graphqlResponse = {
        errors: [
          {
            type: 'NOT_FOUND',
            message: 'Resource not found',
          },
        ],
      }

      mockFetch.mockResolvedValue(jsonResponse(graphqlResponse))

      await expect(
        getEntryContent(mockOptions, 'abc123', ['file.txt']),
      ).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.NOT_FOUND,
          JSON.stringify(graphqlResponse.errors),
        ),
      )
    })
  })

  describe('getSchema', () => {
    it('should throw GitAdapterError with FORBIDDEN when GitHub responds with status 403', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ message: 'Access forbidden' }, 403),
      )

      await expect(getSchema(mockOptions, 'abc123')).rejects.toThrow(
        new GitAdapterError(ErrorCode.FORBIDDEN, 'Access forbidden'),
      )
    })

    it('should throw GitAdapterError with FORBIDDEN when GraphQL returns FORBIDDEN error', async () => {
      const graphqlResponse = {
        errors: [
          {
            type: 'FORBIDDEN',
            message: 'Access denied',
          },
        ],
      }

      mockFetch.mockResolvedValue(jsonResponse(graphqlResponse))

      await expect(getSchema(mockOptions, 'abc123')).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.FORBIDDEN,
          JSON.stringify(graphqlResponse.errors),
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
        mockFetch.mockResolvedValue(jsonResponse({ data: { repository } }))

        await expect(getSchema(mockOptions, 'abc123')).rejects.toMatchObject({
          code,
        })
      },
    )

    it('should return an empty schema file as empty schema', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({
          data: {
            repository: { commit: { oid: 'abc123' }, object: { text: '' } },
          },
        }),
      )

      await expect(getSchema(mockOptions, 'abc123')).resolves.toBe('')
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
        mockFetch.mockResolvedValue(
          jsonResponse({ data: { repository: repository } }),
        )

        await expect(getLatestCommitHash(mockOptions, 'ref')).resolves.toEqual(
          expectedCommitHash,
        )
      },
    )

    it('should throw GitAdapterError with NOT_FOUND when the ref does not lead to a commit', async () => {
      // e.g. an expression for a tree, of which only commits are selected
      mockFetch.mockResolvedValue(
        jsonResponse({ data: { repository: { ref: null, object: {} } } }),
      )

      await expect(
        getLatestCommitHash(mockOptions, 'main:path'),
      ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
    })

    it('should resolve a name used by both a branch and a tag to the branch', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({
          data: {
            repository: {
              branch: { target: { oid: 'branch-commit' } },
              ref: { target: { oid: 'tag-commit' } },
              object: { oid: 'tag-commit' },
            },
          },
        }),
      )

      await expect(getLatestCommitHash(mockOptions, 'same')).resolves.toEqual(
        'branch-commit',
      )
      const request = postedBody(0) as {
        variables: Record<string, string>
      }
      expect(request.variables).toMatchObject({
        ref: 'same',
        branchRef: 'refs/heads/same',
      })
    })

    it('should throw GitAdapterError with UNAUTHORIZED when GitHub responds with status 401', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ message: 'Invalid credentials' }, 401),
      )

      await expect(getLatestCommitHash(mockOptions, 'main')).rejects.toThrow(
        new GitAdapterError(ErrorCode.UNAUTHORIZED, 'Invalid credentials'),
      )
    })

    it('should throw GitAdapterError with TOO_MANY_REQUESTS when GraphQL returns RATE_LIMITED error', async () => {
      const graphqlResponse = {
        errors: [
          {
            type: 'RATE_LIMITED',
            message: 'Rate limit exceeded',
          },
        ],
      }

      mockFetch.mockResolvedValue(jsonResponse(graphqlResponse))

      await expect(getLatestCommitHash(mockOptions, 'main')).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.TOO_MANY_REQUESTS,
          JSON.stringify(graphqlResponse.errors),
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

    it('should throw GitAdapterError with CONFLICT when GitHub responds with status 409', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ message: 'Merge conflict detected' }, 409),
      )

      await expect(createCommit(mockOptions, mockCommitDraft)).rejects.toThrow(
        new GitAdapterError(ErrorCode.CONFLICT, 'Merge conflict detected'),
      )
    })

    it('should pass the parent commit as expected head of the branch', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ data: { commitCreate: { commit: { oid: 'new123' } } } }),
      )

      await expect(createCommit(mockOptions, mockCommitDraft)).resolves.toEqual(
        { commitHash: 'new123' },
      )
      const request = postedBody(0) as {
        query: string
        variables: { precedingCommitSha: string }
      }
      expect(request.query).toContain('expectedHeadOid: $precedingCommitSha')
      expect(mockFetch.mock.calls[0][0]).toBe('https://api.github.com/graphql')
      expect(mockFetch.mock.calls[0][1]).toMatchObject({
        method: 'POST',
        headers: {
          authorization: 'Bearer test-token',
          'content-type': 'application/json',
        },
      })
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
        mockFetch.mockResolvedValue(
          jsonResponse({
            data: { commitCreate: { commit: { oid: 'new123' } } },
          }),
        )

        await createCommit(mockOptions, {
          ...mockCommitDraft,
          body,
        })
        const request = postedBody(0) as {
          query: string
          variables: { commitHeadline: string; commitBody: string | null }
        }
        expect(request.query).toContain('headline: $commitHeadline')
        expect(request.query).toContain('body: $commitBody')
        expect(request.variables.commitHeadline).toEqual('Test commit')
        expect(request.variables.commitBody).toEqual(expectedBody)
      },
    )

    // the format of the trailer is covered by the unit tests of createCommitMessage()
    it('should pass the author of a commit draft as co-author trailer in the body', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ data: { commitCreate: { commit: { oid: 'new123' } } } }),
      )

      await createCommit(mockOptions, {
        ...mockCommitDraft,
        author: { name: 'Jane Doe', email: 'jane@example.com' },
      })
      const request = postedBody(0) as {
        variables: { commitBody: string | null }
      }
      expect(request.variables.commitBody).toEqual(
        'Co-authored-by: Jane Doe <jane@example.com>',
      )
    })

    it('should write the schema of a commit draft to the schema file', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ data: { commitCreate: { commit: { oid: 'new123' } } } }),
      )

      await createCommit(mockOptions, {
        ...mockCommitDraft,
        schema: 'type Query { a: String }',
      })
      const request = postedBody(0) as {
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
      mockFetch.mockResolvedValue(
        jsonResponse({ data: { commitCreate: { commit: { oid: 'new123' } } } }),
      )

      await createCommit(mockOptions, mockCommitDraft)
      const request = postedBody(0) as {
        variables: { additions: unknown[] }
      }
      expect(request.variables.additions).toEqual([])
    })

    it('should throw GitAdapterError with INTERNAL_ERROR when GitHub returns no commit', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ data: { commitCreate: null } }),
      )

      await expect(
        createCommit(mockOptions, mockCommitDraft),
      ).rejects.toMatchObject({ code: ErrorCode.INTERNAL_ERROR })
    })

    it('should throw GitAdapterError with CONFLICT when GraphQL returns STALE_DATA error', async () => {
      const graphqlResponse = {
        errors: [
          {
            type: 'STALE_DATA',
            message: 'The expected head OID does not match',
          },
        ],
      }

      mockFetch.mockResolvedValue(jsonResponse(graphqlResponse))

      await expect(createCommit(mockOptions, mockCommitDraft)).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.CONFLICT,
          JSON.stringify(graphqlResponse.errors),
        ),
      )
    })
  })

  describe('getFileHashes', () => {
    it('should throw GitAdapterError with NOT_FOUND when GitHub responds with status 404', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse({ message: 'Repository not found' }, 404),
      )

      await expect(getFileHashes(mockOptions, 'abc123')).rejects.toThrow(
        new GitAdapterError(ErrorCode.NOT_FOUND, 'Repository not found'),
      )
    })

    it('should throw GitAdapterError with NOT_FOUND when the SHA identifies no commit', async () => {
      mockFetch.mockResolvedValue(
        jsonResponse(
          {
            message:
              'Invalid object requested. SHA must identify a commit or a tree.',
          },
          422,
        ),
      )

      await expect(getFileHashes(mockOptions, 'abc123')).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.NOT_FOUND,
          'Commit "abc123" not found in Git repository "test-owner/test-repo"',
        ),
      )
    })

    it('should request the tree of the commit with the token', async () => {
      mockFetch.mockResolvedValue(jsonResponse({ truncated: false, tree: [] }))

      await getFileHashes(mockOptions, 'abc123')

      expect(mockFetch.mock.calls[0][0]).toBe(
        'https://api.github.com/repos/test-owner/test-repo/git/trees/abc123?recursive=1',
      )
      expect(mockFetch.mock.calls[0][1]).toMatchObject({
        method: 'GET',
        headers: {
          authorization: 'Bearer test-token',
          accept: 'application/vnd.github+json',
        },
      })
    })

    it('should report a failed request with a response that is not JSON', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 502,
        json: () => Promise.reject(new SyntaxError('Unexpected token <')),
      } as Response)

      await expect(getFileHashes(mockOptions, 'abc123')).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.INTERNAL_ERROR,
          'GitHub request failed with status 502',
        ),
      )
    })

    it('should report a request without response with INTERNAL_ERROR', async () => {
      mockFetch.mockRejectedValue(new TypeError('fetch failed'))

      await expect(getFileHashes(mockOptions, 'abc123')).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.INTERNAL_ERROR,
          'GitHub request failed: fetch failed',
        ),
      )
    })

    it('should throw GitAdapterError with INTERNAL_ERROR when API indicates truncated tree', async () => {
      const truncatedResponse = jsonResponse({
        truncated: true,
        tree: [],
      })

      mockFetch.mockResolvedValue(truncatedResponse)

      await expect(getFileHashes(mockOptions, 'abc123')).rejects.toThrow(
        new GitAdapterError(
          ErrorCode.INTERNAL_ERROR,
          'Too many files in repository.',
        ),
      )
    })
  })
})
