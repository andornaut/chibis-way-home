# Controls and interface

Chibi plays in landscape with touch Move, Jump and Use, plus keyboard and mouse controls.
Discrete pointer actions share a 500 ms hold by default. Pause and Menu share one entry and
contain Achievements, Settings and Cheats. Back restores the invoking view, Close dismisses the top
dialog, and Resume returns to play. Modal input and keyboard focus stay in the top card.
On Start, Escape opens Menu, and one status line below the actions shows a notice, such as a failed save. During active, pausable play, Escape opens Pause. A foreground
surface keeps its own dismissal action, so Escape from Settings returns to Pause and
the next fresh press resumes play. Enter and Space each toggle an available focused
switch once per press. A footer with two actions centres them as one group, 16 px apart,
with the primary on the right.

Reference: [screen and controls](../../gameplay/rules.md#screen-and-controls),
[interface](../../gameplay/rules.md#interface), [screens and UI](../../src/README.md#screens-and-ui),
[controls](../../art/controls.md), [layout](../../art/layout.md).

Decisions and reasons: [Controls and touch](../summaries/controls-and-touch.md) and [Interface and modals](../summaries/interface-and-modals.md).
