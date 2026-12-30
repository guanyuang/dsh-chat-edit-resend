# Changelog

All notable changes to this project are documented here. The project follows
[Semantic Versioning](https://semver.org/).

## [0.1.1] - 2026-12-30

### Changed

- Recommended the Git-based plugin market index source so installation does
  not depend on `raw.githubusercontent.com` being reachable.
- Added public repository, license, changelog, and marketplace index metadata.

## [0.1.0] - 2026-12-30

### Added

- An **Edit and resend** action next to the copy action on durable user messages.
- A dialog for editing the original message and resending it with `Ctrl/⌘ + Enter`.
- Forking at the completed prefix before the edited message, sending the new text
  in the child conversation, and opening that child automatically.
- A clear failure state when the fork fails or when sending after a successful
  fork fails, with an action to open the new conversation and retry manually.
- Pure-text eligibility checks, `session/fork` access checks, focus management,
  keyboard handling, and localized Chinese and English copy.
- Flow tests covering message parsing, fork boundaries, cancellation, fork
  failure, send failure, and busy-state behavior.

### Known limitations

- Only pure-text user messages can be edited. Messages with images or files do
  not show the action.
- DSH conversation logs are immutable, so editing creates an independent child
  conversation instead of switching versions inside the original conversation.
- The plugin depends on the `0.4.0-rc.2` series of DSH client APIs.
