import { ErrorCode } from '@commitspark/git-adapter'
import {
  createCommit,
  getEntriesByIds,
  getEntryHashes,
} from '../../../src/github-adapter'
import { GitHubRepositoryOptions } from '../../../src'

describe('Entry hashes', () => {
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

  it('should list entry files with their blob hash', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        truncated: false,
        tree: [
          {
            path: 'commitspark/entries',
            mode: '040000',
            type: 'tree',
            sha: 'sha-folder',
          },
          {
            path: 'commitspark/entries/a.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-a',
          },
          {
            path: 'commitspark/entries/b.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-b',
          },
          {
            path: 'commitspark/entries/README.md',
            mode: '100644',
            type: 'blob',
            sha: 'sha-r',
          },
          {
            path: 'commitspark/schema/schema.graphql',
            mode: '100644',
            type: 'blob',
            sha: 'sha-s',
          },
        ],
      }),
    )

    await expect(getEntryHashes(mockOptions, 'abc123')).resolves.toEqual([
      { id: 'a', hash: 'sha-a' },
      { id: 'b', hash: 'sha-b' },
    ])
  })

  it('should list entry files in subfolders with their path as ID', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        truncated: false,
        tree: [
          {
            path: 'commitspark/entries/blog/2024/a.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-a',
          },
          {
            path: 'commitspark/entries/blog/b.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-b',
          },
        ],
      }),
    )

    await expect(getEntryHashes(mockOptions, 'abc123')).resolves.toEqual([
      { id: 'blog/2024/a', hash: 'sha-a' },
      { id: 'blog/b', hash: 'sha-b' },
    ])
  })

  it('should ignore hidden files and folders and symbolic links', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        truncated: false,
        tree: [
          {
            path: 'commitspark/entries/.a.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-a',
          },
          {
            path: 'commitspark/entries/.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-empty',
          },
          {
            path: 'commitspark/entries/.hidden/b.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-b',
          },
          {
            path: 'commitspark/entries/folder/.hidden/c.yaml',
            mode: '100644',
            type: 'blob',
            sha: 'sha-c',
          },
          {
            path: 'commitspark/entries/link.yaml',
            mode: '120000',
            type: 'blob',
            sha: 'sha-link',
          },
          {
            path: 'commitspark/entries/folder/d.yaml',
            mode: '100755',
            type: 'blob',
            sha: 'sha-d',
          },
        ],
      }),
    )

    await expect(getEntryHashes(mockOptions, 'abc123')).resolves.toEqual([
      { id: 'folder/d', hash: 'sha-d' },
    ])
  })

  it('should retrieve entries in subfolders', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        data: {
          repository: {
            commit: { oid: 'abc123' },
            file0: { text: 'metadata:\n  type: A\ndata:\n  field: value\n' },
          },
        },
      }),
    )

    const entries = await getEntriesByIds(mockOptions, 'abc123', ['blog/a'])

    const query = postedBody(0) as { query: string }
    expect(query.query).toContain('"abc123:commitspark/entries/blog/a.yaml"')
    expect(entries).toEqual([
      { id: 'blog/a', metadata: { type: 'A' }, data: { field: 'value' } },
    ])
  })

  it.each([['../schema/schema'], ['.hidden'], ['folder//a']])(
    'should reject invalid entry ID %s without querying GitHub',
    async (id) => {
      await expect(
        getEntriesByIds(mockOptions, 'abc123', [id]),
      ).rejects.toMatchObject({ code: ErrorCode.BAD_REQUEST })
      expect(mockFetch).not.toHaveBeenCalled()
    },
  )

  it('should retrieve only requested entries', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        data: {
          repository: {
            commit: { oid: 'abc123' },
            file0: { text: 'metadata:\n  type: A\ndata:\n  field: value\n' },
            file1: null,
          },
        },
      }),
    )

    const entries = await getEntriesByIds(mockOptions, 'abc123', [
      'a',
      'missing',
    ])

    expect(mockFetch).toHaveBeenCalledTimes(1)
    const query = postedBody(0) as { query: string }
    expect(query.query).toContain('"abc123:commitspark/entries/a.yaml"')
    expect(query.query).toContain('"abc123:commitspark/entries/missing.yaml"')
    expect(entries).toEqual([
      { id: 'a', metadata: { type: 'A' }, data: { field: 'value' } },
    ])
  })

  it.each([
    ['invalid YAML', 'a: [\n', 'is no valid YAML'],
    [
      'YAML without a mapping',
      'just text\n',
      'does not contain a YAML mapping',
    ],
    ['an empty file', '', 'does not contain a YAML mapping'],
    ['a YAML list', '- a\n', 'does not contain a YAML mapping'],
  ])(
    'should report an entry file with %s as invalid repository data',
    async (_description, text, message) => {
      mockFetch.mockResolvedValue(
        jsonResponse({
          data: {
            repository: { commit: { oid: 'abc123' }, file0: { text: text } },
          },
        }),
      )

      await expect(
        getEntriesByIds(mockOptions, 'abc123', ['a']),
      ).rejects.toMatchObject({
        code: ErrorCode.BAD_REPOSITORY_DATA,
        message: expect.stringContaining(`Entry file of entry "a" ${message}`),
      })
    },
  )

  it('should report an unknown commit as not found instead of returning no entries', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({ data: { repository: { commit: null, file0: null } } }),
    )

    await expect(
      getEntriesByIds(mockOptions, 'abc123', ['a']),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
    const query = postedBody(0) as { query: string }
    expect(query.query).toContain('commit: object(expression: "abc123")')
  })

  it('should report a hash of an object that is no commit as not found', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        data: { repository: { commit: {}, file0: { text: 'x' } } },
      }),
    )

    await expect(
      getEntriesByIds(mockOptions, 'abc123', ['a']),
    ).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
  })

  it('should skip an entry path that is a folder', async () => {
    mockFetch.mockResolvedValue(
      jsonResponse({
        data: { repository: { commit: { oid: 'abc123' }, file0: {} } },
      }),
    )

    await expect(
      getEntriesByIds(mockOptions, 'abc123', ['a']),
    ).resolves.toEqual([])
  })

  it('should not query GitHub when no entries are requested', async () => {
    await expect(getEntriesByIds(mockOptions, 'abc123', [])).resolves.toEqual(
      [],
    )
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('should reject commits with invalid entry IDs without calling GitHub', async () => {
    await expect(
      createCommit(mockOptions, {
        ref: 'main',
        parentSha: 'abc123',
        message: 'test',
        entries: [
          {
            id: '../schema/schema',
            metadata: { type: 'A' },
            data: null,
            deletion: false,
          },
        ],
      }),
    ).rejects.toMatchObject({ code: ErrorCode.BAD_REQUEST })
    expect(mockFetch).not.toHaveBeenCalled()
  })
})
