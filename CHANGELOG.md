# Changelog

Entries up to 0.0.5 were reconstructed from the commit history on 2026-11-13.

## 0.0.8 (2026-12-20)

### Changed

- **Needs Sharkord 0.0.35 or newer.** Built against Sharkord 0.0.35's plugin SDK
  (`scripts/setup.ts`), which is version 3, and Sharkord loads only a plugin built for its own SDK
  version: 0.0.34 and older refuse 0.0.8, and 0.0.35 refuses 0.0.7. Update Sharkord and the plugin
  together. Existing shares carry on.
- `UPLOAD_FILES` to share and `MANAGE_STORAGE` to list every share are now fixed requirements.
  Sharkord 0.0.35 dropped the per-role access settings for a plugin's actions and routes, so an
  admin can no longer widen or narrow them, and any such setting made before no longer applies.
  The download links stay public, as they always were by default. Who sees the button is still
  set under the plugin's component access.
- The minute-by-minute clean-up runs as a Sharkord task, which stops with the plugin and never
  overlaps itself.
- **Redirect attachments over (MB)** now applies only in server channels: Sharkord 0.0.35 no
  longer shows plugins the attachments sent in direct messages.

### Added

- The button works in a thread's composer, where Sharkord 0.0.35 now shows it, and the card is
  posted in that thread.

### Removed

- Sharing in a direct message. Sharkord 0.0.35 lets a plugin post only in its own conversations, so
  the card could no longer be posted there and the whole upload would be wasted. The button is
  hidden in direct messages, and starting a share in one is refused before anything is uploaded.

## 0.0.7 (2026-12-13)

### Changed

- Built and tested against Sharkord 0.0.33's plugin SDK (`scripts/setup.ts`). The SDK is still
  version 2 and only gained features, so 0.0.6 keeps working on 0.0.30 to 0.0.33.

### Fixed

- A chunk that can't be saved now tells the uploader "The chunk couldn't be saved." instead of the
  server's error, which could name the upload's path on the server. The full error goes to the
  server's log.

## 0.0.6 (2026-11-13)

### Security

- A storage limit per member (default 5 GB) and a cap on each member's unfinished uploads
  (default 3), so no one member can fill the total.
- File names lose invisible and direction-changing marks, so a file's type reads as it is, and are
  capped by character, so a name never breaks the download header.

### Fixed

- A range whose last byte comes before its first is ignored, as RFC 9110 says, instead of refused.

### Changed

- `bun audit` runs weekly as well as on every push, in its own workflow (`.github/workflows/audit.yml`), so a new advisory shows up even when nothing is pushed.
- The repo is now `shiver-temp-share`; the plugin id stays `temp-share`, so existing shares carry
  on.
- The docs follow the Shiver standard ([docs/standards.md](docs/standards.md)): AGENTS.md,
  ARCHITECTURE.md, SECURITY.md, RELEASING.md and docs/decisions.md are new. CI checks the docs, the
  versions, the tests, the dependencies and the types.

## 0.0.5 (2026-11-11)

### Added

- A switch to show the button in every channel again. Deleting the sharing channel resets it.

## 0.0.4 (2026-11-11)

### Added

- A file sharing channel setting, to show the button only there.

## 0.0.3 (2026-11-11)

### Changed

- Renamed to Shiver Temp Share; the logo ships with the plugin.

## 0.0.2 (2026-11-11)

### Changed

- The composer button and the cards use Sharkord's own Button and Popover.

## 0.0.1 (2026-11-11)

- The first release: share large files with links that expire after a time or a number of
  downloads.
