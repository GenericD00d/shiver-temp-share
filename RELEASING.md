# Releasing

Releases are built and published from one machine with Sharkord's plugin builder, which uploads the
plugin's archive and its checksum to a GitHub release. The server manager installs from there.

## Versions

- Bump `version` in `manifest.json` and `package.json` together: Sharkord reports the manifest's,
  and the builder names the release after it.
- Turn `## Unreleased` in CHANGELOG.md into `## <version> (<YYYY-MM-DD>)`.
- `python3 scripts/check-version.py` fails when the two versions disagree, or the changelog has no
  entry for the version. CI runs it.
- **A published version is never deleted or replaced.** A bad release is fixed by the next version.
  Checksums only prove a download matches its own release, so "same version, same bytes" is the one
  guarantee left; reusing a number breaks it. A tag ruleset on `v*` (Settings, Rules) blocks
  deleting or moving a release tag.

## Keys

**There is no signing key yet.** A release's archive is checked against the checksum in its
`<version>.json`, published in the same release. That proves the download is intact, not who made
it. Signing releases with a key that never leaves the owner's machine is planned across the Shiver
repos (see the manager's RELEASING.md).

Publishing needs a GitHub token that can create releases on this repo, in `GITHUB_TOKEN` in `.env`.

## Building

```bash
bun run setup     # once: clones and links the Sharkord SDK and builder
bun test src
bun run build
```

## Signing and publishing

```bash
bun run publish   # builds, then creates the release: temp-share-<version>.tar.gz and <version>.json
```

Nothing is signed yet (see [Keys](#keys)). The archive's name, and the checksum file beside it, are
a contract with the server manager's `plugins.json`
([docs/standards.md](docs/standards.md#contracts-between-the-repos)).

## Verifying a release

Download both files from the release, then:

```bash
sha256sum temp-share-<version>.tar.gz   # matches "checksum" in <version>.json
tar -tvf temp-share-<version>.tar.gz    # plain files only (each line starts with -): manifest.json, server/, client/
```

The builder writes a plain tar, despite the `.tar.gz` name, so `tar -z` refuses it; plain `tar` reads
either.

Then install it on a test server, with the manager or by hand, and share and download a file.

## If a key is lost or leaked

- **The GitHub token**: revoke it on GitHub and make a new one. Anyone holding it could publish a
  release the manager would offer; delete any release you didn't make, and say so publicly.
- **Once there is a signing key**, it needs two backups kept apart, as Shiver's RELEASING.md
  describes.
