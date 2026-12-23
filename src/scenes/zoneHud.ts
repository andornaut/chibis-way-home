import {
  coarsePointer,
  touchScreen,
} from "@andornaut/game-kit/runtime/web/input/dom/coarsePointer";
import { bindHudDiscHeld, type HudDiscHeld } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";
import { Core, type Scene } from "phaser";

import { TEXT } from "../data/text.ts";
import { TOUCH } from "../data/touch.ts";
import type { Point } from "../data/types/index.ts";
import { STAGE_PROGRESS_STYLE } from "../presentation/index.ts";
import {
  createStageProgress,
  createTouchControls,
  type HeldTouch,
  hudClearance,
  moveHintView,
  shifted,
  STAGE_PROGRESS_RECT,
  type StageProgressView,
  type TouchControl,
  type TouchControlsState,
  type TouchControlsView,
  type TouchLayout,
  touchLayout,
  type TouchSetting,
  touchSettingShown,
} from "../ui/index.ts";
import { mountSceneView, sceneDomUi, sceneFrameInsets } from "./domUi.ts";
import { modalInput } from "./modalInput.ts";
import { canvasRect, sceneFit, sceneViewShift } from "./playCamera.ts";
import { paletteColour } from "./scenePalette.ts";

const TOUCH_BUTTONS: readonly TouchControl[] = ["jump", "use"];

// What the HUD reads of the zone it draws over.
export interface ZoneHudContext {
  // Touches the scene does not take (watchZoneTouches).
  readonly buttonTouches: ReadonlySet<number>;
  readonly heldTouches: ReadonlyMap<number, HeldTouch>;
  readonly loading: () => boolean;
  readonly playCovered: () => boolean;
}

export interface ZoneHudView {
  // Jump and Use, each a HUD disc held while a press holds it.
  readonly holds: Readonly<Record<TouchControl, Pick<HudDiscHeld, "held" | "release">>>;
  readonly progress: Pick<StageProgressView, "place" | "setVisible" | "update">;
  readonly touch: Pick<TouchControlsView, "render" | "root">;
}

// A zone's HTML HUD: the stage progress strip and the touch controls (the move hint, Jump and
// Use), drawn in canvas coordinates with the play view's shift applied once.
export class ZoneHud<View extends ZoneHudView = ZoneHudView> {
  buttons: TouchControlsState["buttons"];
  controls: TouchControlsState["controls"];
  readonly view: View;
  private readonly context: ZoneHudContext;
  private readonly scene: Scene;

  constructor(context: ZoneHudContext, scene: Scene, view: View) {
    this.context = context;
    this.scene = scene;
    this.view = view;
    const layout = this.layout();
    const visual = (centre: Point) => ({
      centre,
      expanded: false,
      pose: "rest" as const,
      shown: false,
    });
    const rest = shifted(sceneViewShift(scene), layout.moveHint.centre);
    this.controls = { knob: visual(rest), move: visual(rest) };
    this.buttons = { layout: layout.buttons, pressable: false, shown: false };
  }

  // The touch controls in the game area (touchLayout), clear of the frame's safe-area insets.
  private layout(): TouchLayout {
    const shift = sceneViewShift(this.scene);
    const canvas = canvasRect(this.scene);
    return touchLayout(hudClearance(sceneFrameInsets(this.scene), sceneFit(this.scene)), {
      ...canvas,
      x: canvas.x - shift.x,
      y: canvas.y - shift.y,
    });
  }

  // Whether Jump and Use are held.
  held(): Readonly<Record<TouchControl, boolean>> {
    return { jump: this.view.holds.jump.held(), use: this.view.holds.use.held() };
  }

  release(): void {
    TOUCH_BUTTONS.forEach((control) => this.view.holds[control].release());
  }

  // Scene visibility can change while a room holds the zone paused.
  syncVisibility(): void {
    const shown = !this.context.loading() && this.scene.scene.isVisible();
    this.view.touch.root.hidden = !shown;
    this.view.progress.setVisible(shown);
  }

  private render(): void {
    this.view.touch.render({
      buttons: this.buttons,
      canvas: canvasRect(this.scene),
      controls: this.controls,
      viewShift: sceneViewShift(this.scene),
    });
  }

  placeButtons(): void {
    this.buttons = { ...this.buttons, layout: this.layout().buttons };
  }

  // Settings update the drawings immediately, including while the world is paused.
  showTouchControls(settings: Readonly<Record<TouchSetting, boolean>>): void {
    const { buttonTouches, heldTouches, playCovered } = this.context;
    const touch = !playCovered() && coarsePointer(window);
    const hint =
      settings.moveControls && touch && (heldTouches.size > 0 || buttonTouches.size === 0);
    this.showTouchButtons(settings.actionButtons);
    this.controls = {
      knob: { ...this.controls.knob, shown: hint },
      move: { ...this.controls.move, shown: hint },
    };
    this.render();
    this.syncVisibility();
  }

  // Jump and Use take touches on any touch screen, and show where the primary pointer is coarse,
  // with the Action buttons setting on, while play is uncovered. Hidden, they still press.
  showTouchButtons(setting: boolean): void {
    const pressable = touchScreen(window);
    const shown = pressable && coarsePointer(window) && setting && !this.context.playCovered();
    this.buttons = { ...this.buttons, pressable, shown };
  }

  // The move hint rests at the bottom-left when idle, follows an eligible movement touch and
  // stays hidden during button-only presses. A second finger on a button keeps the mover's hint.
  drawMoveHint(touches: readonly HeldTouch[]): void {
    const shown =
      !this.context.playCovered() &&
      coarsePointer(window) &&
      touchSettingShown("moveControls") &&
      (touches.length > 0 || this.context.buttonTouches.size === 0);
    const { moveHint } = this.layout();
    const rest = shifted(sceneViewShift(this.scene), moveHint.centre);
    const view = moveHintView(TOUCH, moveHint.knobReach, rest, touches);
    this.controls = {
      ...this.controls,
      knob: { centre: view.knob, expanded: false, pose: view.knobTag, shown },
      move: { centre: view.centre, expanded: false, pose: view.ringTag, shown },
    };
    this.render();
  }

  drawProgress(fraction: number): void {
    this.view.progress.place(STAGE_PROGRESS_RECT);
    this.view.progress.update(fraction);
  }
}

export type MountedZoneHud = ZoneHud<{
  readonly holds: Readonly<Record<TouchControl, HudDiscHeld>>;
  readonly progress: StageProgressView;
  readonly touch: TouchControlsView;
}>;

// Mounts the HUD in scene's UI layer until the scene shuts down.
export function mountZoneHud(context: ZoneHudContext, scene: Scene): MountedZoneHud {
  const layer = sceneDomUi(scene);
  const document = layer.element.ownerDocument;
  const touch = createTouchControls(
    document,
    {
      cream: paletteColour(scene, "cream"),
      ink: paletteColour(scene, "ink"),
      white: paletteColour(scene, "white"),
    },
    TEXT.buttons,
  );
  const progress = createStageProgress(document, STAGE_PROGRESS_STYLE, TEXT.stageProgress.label);
  // A touch or pen press holds its disc while play takes input, and the move hint treats it as
  // a button touch (watchZoneTouches); a mouse press there is the playfield's.
  const accepts = () =>
    modalInput(scene).accepts() && scene.scene.isActive() && !context.playCovered();
  const pointerTypes = ["pen", "touch"] as const;
  const holds = Object.fromEntries(
    TOUCH_BUTTONS.map((control) => [
      control,
      bindHudDiscHeld({ accepts, onHeld: () => {}, pointerTypes }, touch.discs[control]),
    ]),
  ) as Record<TouchControl, HudDiscHeld>;
  const hud: MountedZoneHud = new ZoneHud(context, scene, { holds, progress, touch });
  mountSceneView(scene, progress.root);
  mountSceneView(scene, touch.root);
  const visible = () => hud.syncVisibility();
  scene.game.events.on(Core.Events.PRE_RENDER, visible);
  scene.events.once("shutdown", () => {
    scene.game.events.off(Core.Events.PRE_RENDER, visible);
    TOUCH_BUTTONS.forEach((control) => holds[control].dispose());
  });
  hud.syncVisibility();
  return hud;
}
