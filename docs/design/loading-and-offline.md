# Loading and offline

The shared loader installs and verifies a full build before play. A device that cannot install
sees Loading failed with Retry. A staged build switches silently at launch or through Update
now after play starts and pending saves settle. Dismissing an offer defers it for the session.
A newer save keeps gameplay and writes fenced until a compatible build loads.

Reference: [startup and update rules](../../gameplay/rules.md#start-screen), [assets and build](../../src/README.md#assets-and-build),
[phone](../../src/README.md#phone).
