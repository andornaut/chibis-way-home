# Controls and interface

Chibi plays in landscape with touch Move, Jump and Use, plus keyboard and mouse controls.
Discrete pointer actions share a 500 ms hold by default. Pause and Menu share one entry and
contain Settings and Achievements. Back restores the invoking view, Close dismisses the top
dialog, and Resume returns to play. Modal input and keyboard focus stay in the top card.
On Start, Escape opens Menu. During active, pausable play, Escape opens Pause. A foreground
surface keeps its own dismissal action, so Escape from Settings returns to Pause and
the next fresh press resumes play. Enter and Space each toggle an available focused
switch once per press. A footer with two actions centres them as one group, 16 px apart,
with the primary on the right.

Reference: [screen and controls](../../gameplay/design.md#screen-and-controls),
[interface](../../gameplay/design.md#interface), [screens and UI](../../src/README.md#screens-and-ui),
[controls](../../art/controls.md), [layout](../../art/layout.md).

## Work items

| ID       | Title                                                                   | Link                               |
| -------- | ----------------------------------------------------------------------- | ---------------------------------- |
| cwh-0008 | Turn the page frame to landscape on portrait touch screens              | [cwh-0008.md](../work/cwh-0008.md) |
| cwh-0009 | Isolate modal input and dim frozen backdrops through game-kit           | [cwh-0009.md](../work/cwh-0009.md) |
| cwh-0016 | Move the interface to an HTML UI layer                                  | [cwh-0016.md](../work/cwh-0016.md) |
| cwh-0019 | Dim and isolate covered modal chrome under strict top-dialog isolation  | [cwh-0019.md](../work/cwh-0019.md) |
| cwh-0020 | Route discrete actions through the shared hold binding                  | [cwh-0020.md](../work/cwh-0020.md) |
| cwh-0022 | Set discrete control holds to 500 ms                                    | [cwh-0022.md](../work/cwh-0022.md) |
| cwh-0023 | Draw the loading failure Retry on the primary plate                     | [cwh-0023.md](../work/cwh-0023.md) |
| cwh-0024 | Size modal cards by width family                                        | [cwh-0024.md](../work/cwh-0024.md) |
| cwh-0025 | Accept the 0.56.1 build in the browser after deployment                 | [cwh-0025.md](../work/cwh-0025.md) |
| cwh-0030 | Set the touch, keyboard and mouse controls                              | [cwh-0030.md](../work/cwh-0030.md) |
| cwh-0032 | Add the start screen, pause card and settings card                      | [cwh-0032.md](../work/cwh-0032.md) |
| cwh-0053 | Add Reduced motion and offer Install in every browser                   | [cwh-0053.md](../work/cwh-0053.md) |
| cwh-0054 | Add the Accessible interface rule                                       | [cwh-0054.md](../work/cwh-0054.md) |
| cwh-0055 | Keep the HUD visible through dialogue and dim it where inert            | [cwh-0055.md](../work/cwh-0055.md) |
| cwh-0056 | Place the touch controls at the control insets inside the view          | [cwh-0056.md](../work/cwh-0056.md) |
| cwh-0057 | Show the touch controls' icons, states and notes in Settings            | [cwh-0057.md](../work/cwh-0057.md) |
| cwh-0061 | Give Restart a close X and focus the primary action first               | [cwh-0061.md](../work/cwh-0061.md) |
| cwh-0062 | Re-offer a waiting update on every start-screen arrival                 | [cwh-0062.md](../work/cwh-0062.md) |
| cwh-0063 | Move the remaining screens to the HTML UI                               | [cwh-0063.md](../work/cwh-0063.md) |
| cwh-0066 | Open Pause or Menu from one shared entry                                | [cwh-0066.md](../work/cwh-0066.md) |
| cwh-0067 | Place the primary action last in action rows                            | [cwh-0067.md](../work/cwh-0067.md) |
| cwh-0069 | Prefix the touch settings rows with Display                             | [cwh-0069.md](../work/cwh-0069.md) |
| cwh-0255 | Name the opening and start screens and the game page from the text data | [cwh-0255.md](../work/cwh-0255.md) |
| cwh-0256 | Adopt the shared Pause and Menu navigation                              | [cwh-0256.md](../work/cwh-0256.md) |
| cwh-0264 | Move developer controls into a Settings Cheats modal                    | [cwh-0264.md](../work/cwh-0264.md) |
| cwh-0272 | Verify Back, Close and Resume navigation                                | [cwh-0272.md](../work/cwh-0272.md) |
| cwh-0273 | Use game-styled keyboard focus on every control                         | [cwh-0273.md](../work/cwh-0273.md) |
| cwh-0274 | Use Game Kit standard game buttons                                      | [cwh-0274.md](../work/cwh-0274.md) |
| cwh-0275 | Open Cheats directly from Menu and Pause                                | [cwh-0275.md](../work/cwh-0275.md) |
| cwh-0277 | Label the Cheats return action Back                                     | [cwh-0277.md](../work/cwh-0277.md) |
| cwh-0282 | Disable Reset save until a real game is saved                           | [cwh-0282.md](../work/cwh-0282.md) |
| cwh-0285 | Move the FPS counter into Settings                                      | [cwh-0285.md](../work/cwh-0285.md) |
| cwh-0286 | Verify and fix modal X pointer dismissal                                | [cwh-0286.md](../work/cwh-0286.md) |
| cwh-0287 | Put the FPS setting at the top of the right Settings column             | [cwh-0287.md](../work/cwh-0287.md) |
| cwh-0288 | Add a centred Back button to Settings                                   | [cwh-0288.md](../work/cwh-0288.md) |
| cwh-0289 | Swap Cheats and Settings in Pause                                       | [cwh-0289.md](../work/cwh-0289.md) |
| cwh-0292 | Fit Settings without scrolling                                          | [cwh-0292.md](../work/cwh-0292.md) |
| cwh-0293 | Simplify Cheats into one compact column                                 | [cwh-0293.md](../work/cwh-0293.md) |
| cwh-0294 | Use one Install action in Settings                                      | [cwh-0294.md](../work/cwh-0294.md) |
| cwh-0295 | Let letterbox taps return from the map                                  | [cwh-0295.md](../work/cwh-0295.md) |
| cwh-0298 | Place Use 70 px left and 70 px up from Jump                             | [cwh-0298.md](../work/cwh-0298.md) |
| cwh-0299 | Let cheats act on the real save                                         | [cwh-0299.md](../work/cwh-0299.md) |
| cwh-0306 | Build every card from shared components and one layout rule             | [cwh-0306.md](../work/cwh-0306.md) |
| cwh-0314 | Place Use 80 px from Jump                                               | [cwh-0314.md](../work/cwh-0314.md) |
| cwh-0318 | Label story dialogue advance Next                                       | [cwh-0318.md](../work/cwh-0318.md) |
| cwh-0326 | Align story navigation with Previous, Next and Skip                     | [cwh-0326.md](../work/cwh-0326.md) |
| cwh-0327 | Prevent screen flashes when opening menus and cards                     | [cwh-0327.md](../work/cwh-0327.md) |
| cwh-0335 | Complete keyboard navigation and align mouse actions                    | [cwh-0335.md](../work/cwh-0335.md) |
| cwh-0337 | Centre dialogue actions and limit Skip to linear pages                  | [cwh-0337.md](../work/cwh-0337.md) |
| cwh-0339 | Show controls on the game website                                       | [cwh-0339.md](../work/cwh-0339.md) |
| cwh-0340 | Align Chibi's homepage with the shared structure                        | [cwh-0340.md](../work/cwh-0340.md) |
| cwh-0342 | Remove redundant homepage navigation                                    | [cwh-0342.md](../work/cwh-0342.md) |
| cwh-0344 | Square the lower edges of game buttons                                  | [cwh-0344.md](../work/cwh-0344.md) |
| cwh-0346 | Keep Start button text inside the rotated face                          | [cwh-0346.md](../work/cwh-0346.md) |
| cwh-0347 | Confirm platform Back before leaving Start                              | [cwh-0347.md](../work/cwh-0347.md) |
| cwh-0350 | Open the Start Menu with Escape                                         | [cwh-0350.md](../work/cwh-0350.md) |
| cwh-0355 | Centre two-action footers as one group                                  | [cwh-0355.md](../work/cwh-0355.md) |
| cwh-0356 | Give the Restart card's Restart the primary face                        | [cwh-0356.md](../work/cwh-0356.md) |
| cwh-0357 | Order keyboard focus left to right in screen order                      | [cwh-0357.md](../work/cwh-0357.md) |
| cwh-0359 | Pin uncounted paging buttons to the row edges                           | [cwh-0359.md](../work/cwh-0359.md) |
| cwh-0362 | Centre the Settings footer actions                                      | [cwh-0362.md](../work/cwh-0362.md) |
| cwh-0363 | Match Ada's Settings diagnostics layout                                 | [cwh-0363.md](../work/cwh-0363.md) |
| cwh-0365 | Space Settings toggle state labels                                      | [cwh-0365.md](../work/cwh-0365.md) |
| cwh-0366 | Use the shared form spacing contract                                    | [cwh-0366.md](../work/cwh-0366.md) |
