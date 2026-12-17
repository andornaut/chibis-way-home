// Pure screen and control geometry shared by the game views.
export {
  ACHIEVEMENTS_FRAME_SPACING,
  achievementsCardProperties,
  achievementsEntryGap,
  achievementsListHeight,
  achievementsListProperties,
  achievementsPageRows,
  achievementsPerPage,
  achievementsRows,
  achievementsSingleColumn,
  achievementsSummaryNeedsLine,
} from "./achievementsCard.ts";
export { ACTION_HELP } from "./actionHelp.ts";
export { buttonFace, type ButtonFaceState } from "./buttonLabel.ts";
export {
  contactBorder,
  contactCueOn,
  contactOverscan,
  contactWorldOffset,
} from "./contactFeedback.ts";
export { type CardWidth } from "./contentCard.ts";
export { HUD_DISC_SIZES, PAUSE_DISC, PAUSE_VISIBLE_DIAMETER } from "./controlChrome.ts";
export {
  DIALOGUE_PORTRAIT_SIZE,
  DIALOGUE_SCREEN,
  dialogueNameTab,
  dialogueSpeakerLayout,
} from "./dialogueScreen.ts";
export {
  FONT_METRICS,
  FONT_ROLES,
  FONT_SCALE,
  TEXT_ROLE_STYLES,
  UI_FONT_FACE,
} from "./fontRoles.ts";
export { hitMargin, type PressArea, pressedArea } from "./hitAreas.ts";
export {
  MAP_PAGE_FRAME,
  MAP_PATH_LOOKS,
  MAP_SCREEN,
  mapLabel,
  type PathLook,
  type PathStroke,
} from "./mapScreen.ts";
export { MENU_PAGE_FRAME, PAGE_FRAME } from "./pageFrame.ts";
export { ENTRY_ORIGIN, ENTRY_WIDTH, PAUSE_BUTTON } from "./pauseCard.ts";
export { areaPoint, areaShift, gameArea, hudClearance, shifted } from "./playView.ts";
export { ROOM_SCREEN } from "./roomScreen.ts";
export {
  RUN_STAT_KEYS,
  runStatLabels,
  STAGE_METRICS,
  type StatsMetricRow,
  statsTotalRows,
  type StatsTotalsSnapshot,
} from "./runStats.ts";
export { SETTINGS_LAYOUT, SETTINGS_ROWS, SWITCH_ROWS } from "./settingsCard.ts";
export { SKILL_ROOM } from "./skillDetails.ts";
export {
  SKILL_ART,
  SKILL_BUTTON,
  SKILL_HUD_GROUP,
  SKILL_HUD_TOP,
  skillButton,
  skillHud,
  skillHudItems,
  skillHudWidth,
} from "./skillHud.ts";
export { STAGE_PROGRESS_RECT } from "./stageProgress.ts";
export {
  STAGE_FACE,
  STAGE_ROW_WIDTH,
  STAGE_SELECT_LAYOUT,
  STAGE_SELECT_WIDTH,
  stagePageOf,
  STAGES_PER_PAGE,
} from "./stageSelectCard.ts";
export { type IconButtonLayout, type StartScreenLayout, startScreenLayout } from "./startScreen.ts";
export {
  pressHitArea,
  pressReach,
  type TouchControl,
  type TouchLayout,
  touchLayout,
  type TouchPress,
} from "./touchControls.ts";
