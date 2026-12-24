# Loading and offline

The shared loader installs and verifies a full build before play. A failed install shows
Loading failed with Retry, and an unsupported browser an error without an action. A staged build switches silently at launch or through Update
now after play starts and pending saves settle. Dismissing an offer defers it for the session.
A newer save keeps gameplay and writes fenced until a compatible build loads.

Reference: [startup and update rules](../../gameplay/rules.md#start-screen), [assets and build](../../src/README.md#assets-and-build),
[phone](../../src/README.md#phone).

Decisions and reasons: [Loading and updates](../summaries/loading-and-updates.md).
