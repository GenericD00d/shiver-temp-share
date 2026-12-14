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

**Every release's `<version>.json` is signed with the Shiver key**: the minisign key Shiver's desktop
updater checks, kept on the owner's machine with two backups (Shiver's
[RELEASING.md](https://github.com/GenericD00d/Shiver/blob/main/RELEASING.md#keys)). The server
manager refuses to install a release without `<version>.json.minisig`, or with one from another key,
so a stolen GitHub token can publish a release but not one any manager installs.

Where it is on the owner's machine is in `KEYS.local.md`, which is git-ignored: a map with no key material, kept only in the owner's checkout.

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

Then sign `<version>.json` and add the signature to the release. Until then, managers refuse the
release. From Shiver's `desktop/` folder, with the key as Shiver's RELEASING.md describes:

```bash
gh release download v<version> -R GenericD00d/shiver-temp-share -p '<version>.json'
bun x tauri signer sign -f /path/to/shiver.key <version>.json   # writes <version>.json.sig
mv <version>.json.sig <version>.json.minisig
gh release upload v<version> -R GenericD00d/shiver-temp-share <version>.json.minisig
```

The archive's name, the checksum file beside it and its signature are
a contract with the server manager's `plugins.json`
([docs/standards.md](docs/standards.md#contracts-between-the-repos)).

## Verifying a release

Download the files from the release, then:

```bash
minisign -Vm <version>.json -P RWQQW6FJ8JoiH9OCzoylrzR48Teh+rcwG584ewgR/vhCwlb80ViRxFAB   # signed with the Shiver key
sha256sum temp-share-<version>.tar.gz   # matches "checksum" in <version>.json
tar -tvf temp-share-<version>.tar.gz    # plain files only (each line starts with -): manifest.json, server/, client/
```

The builder writes a plain tar, despite the `.tar.gz` name, so `tar -z` refuses it; plain `tar` reads
either.

Then install it on a test server, with the manager or by hand, and share and download a file.

## If a key is lost or leaked

- **The GitHub token**: revoke it on GitHub and make a new one. Anyone holding it could publish a
  release, but no manager installs one without the Shiver key's signature.
- **The signing key**: see Shiver's RELEASING.md. Replacing it takes a manager release with the new
  public key.
