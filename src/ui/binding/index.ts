// The press and hold binding of the game's DOM controls, which the crash screen and the loading
// failure card also use, so it stays apart from the rest of the interface.
export {
  assertGameActions,
  bindFactoryAction,
  bindGameActions,
  bindNativeGameActions,
  createGameButton,
  createGameCloseButton,
  createGameFormRow,
  createGameHudDisc,
  createGameNavigationDisc,
  createGamePager,
  declareDefaultAction,
  disposeGameButtons,
  foregroundAction,
  foregroundPolicy,
  foregroundSkip,
  foregroundTargets,
  type GameAction,
  type GameActionOptions,
  type GamePager,
  isDefaultAction,
} from "./actionBinding.ts";
export {
  foregroundGameEscape,
  foregroundInput,
  hasForegroundInput,
  refreshForegroundInput,
} from "./foreground.ts";
