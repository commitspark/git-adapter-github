# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0-beta.5] - 2026-12-14

### Added

- Append field `author` of a commit draft to the commit message body as a `Co-authored-by` trailer, so that GitHub shows
  the person who made a change as a co-author; the owner of the access token stays the author, as GitHub's
  `createCommitOnBranch` cannot set the author

### Changed

- Declare `@commitspark/git-adapter` as peer dependency instead of dependency, so that a project installs a single copy
  shared with the Commitspark GraphQL API and incompatible versions fail at installation

## [2.0.0-beta.4] - 2026-11-26

### Added

- Write field `schema` of a commit draft to the schema file in the same commit as the entries, so that schema and
  entries can be changed together

### Changed

- Resolve a name that is both a branch name and a tag name to the branch explicitly instead of relying on GitHub's
  undocumented precedence, as required by the adapter contract
- Report a missing schema file with `BAD_REPOSITORY_DATA` instead of `NOT_FOUND`, as required by the adapter contract,
  so that callers can tell an incomplete repository from an unknown commit

### Fixed

- Resolve an annotated tag to the commit it points to instead of to the tag object, and refs that do not lead to a
  commit to `NOT_FOUND` instead of to the hash of another object, as required by the adapter contract
- Report entry files with invalid YAML or without a YAML mapping with error code `BAD_REPOSITORY_DATA` and an unknown
  commit in `getEntryHashes()` with `NOT_FOUND` instead of `INTERNAL_ERROR` or an unhandled error, as required by the
  adapter contract
- Report failed requests for entry content with the error code of the HTTP status, e.g. `UNAUTHORIZED`, instead of an
  unhandled error
- Report an unknown commit in `getEntriesByIds()` with `NOT_FOUND` instead of returning no entries
- Cache responses for entries and the schema only if the commit exists, so that a commit requested before it was
  pushed is found once it is pushed, instead of being reported as missing until the cached response expires after
  10 minutes

## [2.0.0-beta.3] - 2026-11-11

### Added

- Support commit message bodies, so that commits can explain a change in more detail than the single-line message

### Changed

- Document that a commit fails with `CONFLICT` if the branch no longer points to `parentSha`

### Fixed

- Throw `INTERNAL_ERROR` instead of a `TypeError` when GitHub unexpectedly returns no commit

## [2.0.0-beta.2] - 2026-10-14

### Changed

- Support entry IDs containing `/` as entries in subfolders of the entry folder, ignore hidden files and folders
  (name starting with `.`) and symbolic links in the entry folder, and reject invalid entry IDs with `BAD_REQUEST`
  before calling GitHub
- Publish separate type declarations for the ESM and CJS builds and reference them per condition in `exports` of
  `package.json`, so that TypeScript projects that import this package from ESM code with `moduleResolution` set to
  `node16` or `nodenext` receive correct types. Type declarations are no longer located in `dist/types`.
- Upgrade to @commitspark/git-adapter 2.0.0-beta.2

## [2.0.0-beta.1] - 2026-09-24

### Changed

- Implement @commitspark/git-adapter interface with `getEntryHashes` and `getEntriesByIds` replacing `getEntries`
  so that callers only need to retrieve changed entries

## [1.0.0] - 2026-02-27

### Changed

- Upgrade to @commitspark/git-adapter 1.0.0

## [0.32.0] - 2026-02-26

### Changed

- Upgrade to @commitspark/git-adapter 0.30.0

## [0.31.1] - 2026-02-20

### Fixed

- Fix commit failure due to double-slash in entry paths

## [0.31.0] - 2026-02-19

### Fixed

- Fix incorrect ESM build configuration leading to broken build output

### Changed

- Upgrade dependencies

## [0.30.0] - 2025-11-28

### Added

- Support loading thousands of entries

### Changed

- Increase request timeout to avoid artificially aborting requests
- Upgrade dependencies

## [0.21.0] - 2025-11-11

### Added

- Add error handling and abstraction for GitHub API responses

## [0.20.0] - 2025-11-08

### Changed

- Upgrade to `@commitspark/git-adapter` 0.20.0
- Refactor implementation to drop dependency injection pattern

### Removed

- Removed separate `setRepositoryOptions()` in favor of less complex configuration on instantiation

## [0.8.3] - 2025-09-16

### Changed

- Upgrade dependencies

## [0.8.2] - 2025-06-20

### Fixed

- Fix missing request cache separation for different authorization headers

### Changed

- Upgrade dependencies

## [0.8.1] - 2025-04-16

### Fixed

- Fix incorrect types export

### Changed

- Improve library exports

## [0.8.0] - 2025-04-13

### Changed

- Refactor library packaging to support ESM and CJS
- Clean up dependencies and relax version constraints

## [0.7.0] - 2024-08-23

### Changed

- Rename Git repository option `personalAccessToken` to `accessToken` to better reflect range of usable tokens
- Upgrade dependencies

## [0.6.0] - 2024-08-17

### Changed

- Upgrade to `@commitspark/git-adapter` 0.13.0
- Upgrade dependencies

## [0.5.0] - 2023-12-12

### Changed

- Add eslint
- Upgrade to `@commitspark/git-adapter` 0.10.0 with new default directories
- Reduce number of files included in NPM package

### Fixed

- Switch to GraphQL query variables to prevent string escaping issues
- Fix build process to include only relevant files
- Refactor content entry instantiation to ignore non-blob objects

## [0.4.0] - 2023-05-12

### Changed

- Rename organization

## [0.3.2] - 2023-05-11

### Fixed

- [#3](https://github.com/commitspark/git-adapter-github/issues/3) Fix text content is not UTF-8 encoded when executing
  mutations
- Update `yaml` library to address [security advisory](https://github.com/advisories/GHSA-f9xv-q969-pqx4)

## [0.3.1] - 2023-05-06

### Fixed

- [#2](https://github.com/commitspark/git-adapter-github/issues/2) Fix error when querying repository without content
  entries

## [0.3.0] - 2023-04-28

### Changed

- Replace constructor use with object literals to prevent polluting DTOs with prototype function
- Update to Git Adapter interface 0.7.0

## [0.2.2] - 2023-03-15

### Changed

- Remove dependency injection package to support bundling with webpack & co.
- Upgrade dependencies

## [0.2.1] - 2023-03-12

### Added

- Throw exception when repository not found when retrieving commit hash

### Fixed

- Fix inadvertent use of HTTP cache for some requests

## [0.2.0] - 2022-12-13

### Added

- Expose schema file path and entries folder path as repository options

## [0.1.0] - 2022-11-04

### Added

- Initial release
