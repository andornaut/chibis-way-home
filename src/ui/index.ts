// The interface: layout of screens and cards, dialogue, input intent, keyboard focus, pause and
// room input, touch settings, control chrome, the map's drawing and the page frame's turn.
export {
  assertGameBound,
  bindGameAction,
  createGameActionRoot,
  declareFocusOrder,
  type GameAction,
} from "./binding/index.ts";
export { actionHelpParts } from "./chrome/actionHelp.ts";
export { helpChromeSvg } from "./chrome/helpChrome.ts";
export { moveHintView } from "./chrome/moveHint.ts";
export { requiredUiFonts, UI_FONT_RESOURCES } from "./chrome/uiFonts.ts";
export {
  type DialogueAction,
  dialogueChoice,
  type DialogueControl,
  type DialogueParagraph,
  dialogueParagraphs,
  dialogueProgress,
  dialogueSkipAvailable,
  type ResolvedDialogueChoice,
} from "./dialogue/conversation.ts";
export { statsStatement } from "./dialogue/statsStatement.ts";
export { modalColour, type Palette } from "./dim/index.ts";
export {
  type AchievementsCardView,
  createAchievementsCard,
  showAchievementsPage,
} from "./dom/achievements.ts";
export { createSkillActionHelp } from "./dom/actionHelp.ts";
export { canvasInk } from "./dom/canvasInk.ts";
export { type CardView, createCard, createMessageCard } from "./dom/card.ts";
export { type CardFrame, kitCardFrame } from "./dom/cardFrame.ts";
export { type CelebrationView, createCelebrationView } from "./dom/celebration.ts";
export {
  type CheatAction,
  type CheatsCardView,
  type CheatsCardWords,
  createCheatsCard,
} from "./dom/cheats.ts";
export { type ChoiceCardView, createChoiceCard } from "./dom/choice.ts";
export { createDeathCard, type DeathCardView } from "./dom/death.ts";
export {
  createDialogueView,
  createStatusPanel,
  type DialogueView,
  onPanel,
  type PanelParagraph,
  showConversationParagraph,
  showPanelParagraph,
  type StatusPanelView,
} from "./dom/dialogue.ts";
export { mountFpsCounter } from "./dom/fpsCounter.ts";
export { createUiLayer, loadUiFonts, UI_DIMMED, type UiLayer } from "./dom/layer.ts";
export { createMap, type MapView } from "./dom/map.ts";
export {
  createOpeningView,
  type OpeningAction,
  type OpeningView,
  showOpeningCaption,
} from "./dom/opening.ts";
export { createPauseView, type PauseView, showPauseMenu, showSkillButton } from "./dom/pause.ts";
export { refuseControl } from "./dom/refusal.ts";
export { createRoomView, roomPortraitProperties, type RoomView } from "./dom/room.ts";
export {
  createSettingsCard,
  type SettingsCardView,
  type SettingsSpriteRow,
  type SettingsSwitch,
  showSteps,
} from "./dom/settings.ts";
export { createSkillDetailsCard } from "./dom/skillDetails.ts";
export { filledFrame } from "./dom/skillDisc.ts";
export { applySkin, UI_FRAMES } from "./dom/skin.ts";
export { createStageProgress, type StageProgressView } from "./dom/stageProgress.ts";
export { createStageSelect, type StageFace, type StageSelectView } from "./dom/stageSelect.ts";
export {
  createStageSummary,
  type StageSummaryView,
  type StageSummaryWords,
} from "./dom/stageSummary.ts";
export { createStart, type StartView } from "./dom/start.ts";
export { TEXT_BUTTON_APPEARANCE } from "./dom/textButton.ts";
export {
  createTouchControls,
  onTouchDisc,
  type TouchControlsState,
  type TouchControlsView,
} from "./dom/touchControls.ts";
export { focusKeyAction, stepFocus } from "./focus/index.ts";
export { DEATH_ACTIONS, type DeathAction } from "./input/deathInput.ts";
export { frameTurn } from "./input/frameTurn.ts";
export {
  combineIntents,
  GAMEPLAY_KEYS,
  type HeldTouch,
  keyIntent,
  touchIntent,
} from "./input/intent.ts";
export { type MapAction, mapKeyAction } from "./input/mapInput.ts";
export { listenMouseActions } from "./input/mouseActions.ts";
export {
  GAMEPLAY_SHORTCUT_KEYS,
  NAVIGATION_SHORTCUT_KEYS,
  PAGE_SHORTCUT_KEYS,
} from "./input/shortcutKeys.ts";
export { stagePickerKey } from "./input/stageSelectInput.ts";
export { achievementsPerPage } from "./layout/index.ts";
export { ACTION_HELP } from "./layout/index.ts";
export {
  contactBorder,
  contactCueOn,
  contactOverscan,
  contactWorldOffset,
} from "./layout/index.ts";
export {
  DIALOGUE_PORTRAIT_SIZE,
  DIALOGUE_SCREEN,
  dialogueNameTab,
  dialogueSpeakerLayout,
} from "./layout/index.ts";
export { MAP_PATH_LOOKS, MAP_SCREEN, type PathLook } from "./layout/index.ts";
export { PAUSE_BUTTON } from "./layout/index.ts";
export { areaPoint, areaShift, gameArea, hudClearance, shifted } from "./layout/index.ts";
export { ROOM_SCREEN } from "./layout/index.ts";
export {
  runStatLabels,
  STAGE_METRICS,
  statsTotalRows,
  type StatsTotalsSnapshot,
} from "./layout/index.ts";
export { SKILL_ART, SKILL_BUTTON, skillHud } from "./layout/index.ts";
export { STAGE_PROGRESS_RECT } from "./layout/index.ts";
export { stagePageOf, STAGES_PER_PAGE } from "./layout/index.ts";
export { type StartScreenLayout, startScreenLayout } from "./layout/index.ts";
export { type TouchControl, type TouchLayout, touchLayout } from "./layout/index.ts";
export { destinationCentre, destinationPathLook, destinationState } from "./map/mapDestinations.ts";
export { bentCurve, curveWalk, pathRects } from "./map/mapPath.ts";
export {
  type CardAction,
  cardBackAction,
  cardKeyAction,
  cardTurnAction,
  pauseKey,
} from "./pause/cardInput.ts";
export { fpsCounterShown, setFpsCounterShown } from "./settings/fpsCounter.ts";
export { reducedMotion, setReducedMotion } from "./settings/reducedMotion.ts";
export {
  setTouchSettingShown,
  TOUCH_SETTINGS,
  type TouchSetting,
  touchSettings,
  touchSettingShown,
} from "./settings/touchControls.ts";
