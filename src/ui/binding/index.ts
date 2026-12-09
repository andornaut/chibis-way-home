// The press and hold binding of the game's DOM controls and their foreground input, which the
// crash screen and the loading failure card also use, so it stays apart from the rest of the
// interface.
export {
  assertGameBound,
  bindGameAction,
  createGameActionRoot,
  createGameButton,
  createGameCloseButton,
  createGameFormRow,
  createGameHudDisc,
  createGameNavigationDisc,
  createGamePager,
  declareDefaultAction,
  declareFocusOrder,
  foregroundAction,
  foregroundPolicy,
  foregroundSkip,
  foregroundTargets,
  type GameAction,
  type GameActionRootOptions,
  type GamePager,
  isDefaultAction,
} from "./actionBinding.ts";
export {
  foregroundGameEscape,
  foregroundInput,
  hasForegroundInput,
  refreshForegroundInput,
} from "./foreground.ts";
