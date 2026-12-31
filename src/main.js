import { Vector3, Matrix } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Ray } from "@babylonjs/core/Culling/ray";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import config from "./config.json";
import { createEngine } from "./core/engine.js";
import { createLoop } from "./core/loop.js";
import { readInput, takeShootPress, takeInteractPress, takeCamTurn, setInteractButton, setDirCapture, takeDirPresses, takeConfirmPress } from "./core/input.js";
import { createStats } from "./core/stats.js";
import { createController, step } from "./logic/controller.js";
import { createSurfaceMap } from "./logic/ice.js";
import { cameraTarget, closestOnRail } from "./logic/rail.js";
import { areaCameraTarget, stepAreaYaw, AREA_CAMERA, HUB_CAMERA, climbCameraSpec, sledCameraSpec, wolfCameraInit, stepWolfCamera, lakeLateralFollow, stepCameraZone, zoneCameraSpec, blendCameraTargets, FLIGHT_CAMERA, flightCameraInit, stepFlightCamera, PUPP_CAMERA, stepPuppCamera, puppCameraSpec } from "./logic/camera.js"; // (T156: + the sky flight camera; T163: + the Magic Show fight camera)
import { createRide, startRide, stepRide, ridePose, padPoint, dismountPoint, nearPad, resetRide } from "./logic/sled.js"; // T111: the sled ride
import { createSledView } from "./actors/sled.js";
import { windPush, windLook, onWindDeck } from "./logic/wind.js"; // T112: wind gusts on the Snow Mountain bridges
import { createSnowballRun, stepSnowballs, hitSnowball, anySnowballTouches } from "./logic/snowballs.js"; // T116: rolling snowballs on the cliff climb
import { buildSnowballView } from "./actors/snowballs.js";
import { buildSigns, nearestSign } from "./world/signs.js"; // T116: wooden sign posts with a dialog
import { buildWindStreaks, setSnowfallHidden } from "./world/village/snowfall.js";
import { createCrystalRun, stepPuzzle, hitCrystal, solveBefore, worldPieces, worldSignature, pickCrystal, CRYSTAL } from "./logic/crystals.js"; // T113: the crystal light puzzles (ice bridges, the cave door)
import { buildCrystalView } from "./world/crystals.js";
import { caveSpan, caveLight, railBox, layoutIcicles, createIcicleRun, stepIcicles, knockIcicle } from "./logic/icicles.js"; // T114: the crystal ice cave and its falling icicles
import { buildIcicleView } from "./world/icicles.js";
import { createSafeGround, noteGrounded, safePoint, resetSafeGround } from "./logic/safeGround.js";
import { createHealth, hazardHit, fall, refill, grantInvuln, isInvulnerable } from "./logic/health.js";
import { nearGate, gateOpening, gatePieces } from "./logic/gate.js";
import { createBoss, startBoss, resetBoss, updateBoss, damageBoss, keepBack, bossBar } from "./logic/boss.js";
import { createShooter, shootTick, pickTarget, AIM } from "./logic/shot.js";
import { createLockMarker } from "./actors/lockMarker.js";
import { canHurt, ENEMY } from "./logic/enemy.js";
import { createBoltPool, createSparklePool } from "./actors/bolt.js";
import { createGems } from "./actors/gems.js";
import { gemsBeforeCheckpoint } from "./logic/gems.js";
import { createEnemies } from "./actors/enemies/index.js";
import { createAnimals } from "./actors/animals/index.js";
import { createMovingPlatforms, createRollers, createDrums, createSealGlow } from "./actors/hazards.js"; // (T139: createSealGlow)
import { attachSoggies, stepSoggy, resetSoggy } from "./logic/soggy.js"; // T136b: the soggy biscuit raft (Spoke 1)
import { sealDefs, createSeals, stepSeals, gateOpenK, sealWorldPieces } from "./logic/seals.js"; // T139: the 3 seals of Spoke 4's courtyard and the arch gate they open
import { sealRingSpots } from "./world/dessert/sealGeo.js"; // T139b: the gate's seal ring (its 3 small medallions show the progress)
import { platformAt } from "./logic/movers.js";
import { createMikoy } from "./actors/mikoy.js";
import { createProgress, isUnlocked, completeStage, nextStage, recordGems, resolveStageId, snowMapReady, loadCheckpoint, saveCheckpoint, clearCheckpoint, unlockAll, setSnowMapUnlocked, getVillageQuests, saveVillageQuests, resetVillageQuests, collectKey, getDessertKeys, getDessertDone, markSpokeDone, setAllSpokesDone, dessertIntroSeen, markDessertIntroSeen, getDessertRiverClean, setDessertRiverClean, resetDessert, setDessertSpokesCleared, getDessertStory, setDessertStory, dessertStoryNpc, dessertTalkRoute, dessertBalloonShown, getSkyDone, setSkyDone, getCastleDoor, setCastleDoor, getCastleFlag, setCastleFlag, thanksRoute } from "./logic/progress.js"; // T152: the Dessert Town story chain (T154: + the balloon step; T161: + the castle door; T163: + the castle flags)
import { routeTalk, startQuests, acceptQuest, stepQuest, thanksTalk, thankQuest, completeQuest, openGate as openQuestGate, isGateOpen, questRows, showsList, QUEST_IDS, QUEST_DEFS, ELDER } from "./logic/quests.js"; // T100: the village quests
import { isDevUrl, loadDevOpts, saveDevOpts, defaultDevOpts, clearSaves, parseCpParam, endZonePoint } from "./logic/devopts.js";
import { assembleStage } from "./world/assemble.js";
import { createTitle } from "./ui/title.js";
import { createFader } from "./ui/fade.js";
import { createStory, loadStory } from "./ui/story.js";
import { createVillagers } from "./world/village/villagers.js"; // T96: the walking villagers
import { setGateDoors } from "./world/village/gateDoors.js"; // T100: the north gate swings open
import { inCave, caveDestination, woodTreePiece } from "./world/area.js";
import { woodTreeSpots, createWoodRun, hitTree, stepWood, collectBundles, solidTrees, barTrees, treeFrac } from "./logic/woodQuest.js"; // T101: the woodcutter's trees
import { buildWoodTrees } from "./world/village/woodTrees.js";
import { createWorld } from "./world/collision.js";
import { pushOut } from "./logic/npcPatrol.js";
import { createHud } from "./ui/hud.js";
import { createFishingUi } from "./ui/fishing.js"; // T102: the fishing minigame
import { createMemoryUi } from "./ui/memoryCards.js"; // T104: the cooking memory game
import { createMemory, flipCard, hideMismatch, isDone as memoryDone, moveCursor, setOfRound } from "./logic/memoryCards.js";
import { createQuiz, answerQuiz, parseMaths, DEFAULT_MATHS } from "./logic/mathsQuiz.js"; // T103: the children's maths quiz
import { createFishing, stepFishing, tapFishing, nextFish } from "./logic/fishing.js";
import { UI_ROOT } from "./ui/util.js";
import { createSfx } from "./audio/sfx.js";
import { createMusic, musicId } from "./audio/music.js";
import { createBossMusic } from "./audio/bossMusic.js";
import { createStageClear } from "./ui/stageClear.js";
import { createPadEdges, requestFullscreenLandscape } from "./ui/util.js";
import { createSplash } from "./ui/splash.js";
import { createCountdown } from "./ui/countdown.js"; // T156: the sky flight's cloud 3-2-1
import "./ui/ui.css";
import { buildLight, createNearShadows, shadowCaster, shadowReceiver, warmShaders, buildPiece, SEE_THROUGH, HIDDEN_LAYER, LIGHT_FX, totemSpot, totemPiece, TOTEM_DIST, applyStageLight } from "./world/pieces.js";
import { chunkSamplePieces } from "./world/chunks.js";
import { loadGraphics, saveGraphics, createFpsWatch, isPhoneLike, shadowProfile, naturalShadowProfile } from "./settings.js";
import { fetchStage, buildStage, applyTheme } from "./world/stage.js";
import { assembleHub, onDrum, atSlideTop, inShaft, atBalloon, BALLOON } from "./world/dessert/hubPlan.js"; // T133: the Dessert Town hub (T154: + the balloon)
import { TAKEOFF, takeoffAt, takeoffFeet } from "./world/dessert/balloonGeo.js"; // T157: the balloon's take-off from Tier 3 (timeline + her place)
import { BOUNCE, bounceArc, bounceStart, drumSquash, drumBreath, createLift, stepLift, liftHeight, liftMoverTime, liftBlocked, slidePath, slideSlip, padBounce } from "./logic/hubRides.js"; // T133 (T137: padBounce, the spoke drums)
import { outfitFor, outfitOverride } from "./logic/outfit.js"; // T123
import { hubGateAt, spokeOfGate, spokeOf, glowFlags, touchesKey, spokeReturn, introWanted } from "./logic/dessertKeys.js"; // T135: the Dessert Town spokes
import { PALETTES, resolveTheme } from "./world/themes.js";
import { CASTLE_STAGE, castleDoorPieces, nearCastleDoor, doorFront, doorSeqAt, doorSeqEvents, atCastleBalloon, castleSpireTop, castleReplaySpot, nearCastleReplay } from "./world/dessert/castlePlan.js"; // T161: Magic Puppupping's castle (the look: world/dessert/castle.js, loaded with the stage)
const SKY_SEE = { behind: 5, radius: 9, groundRadius: SEE_THROUGH.radius }; // T156b: the sky flight's see-through segment (m behind the balloon, radius m) and the ground stages' radius

// Menus and HUD use the neonHearts palette through CSS variables (see ui.css).
{
  const [deep, plum, berry, rose, hot] = PALETTES.neonHearts;
  const root = document.documentElement.style;
  root.setProperty("--ui-deep", deep);
  root.setProperty("--ui-note", plum);
  root.setProperty("--ui-stage", berry);
  root.setProperty("--ui-title", rose);
  root.setProperty("--ui-button", hot);
  root.setProperty("--ui-heart", hot);
}

const fader = createFader(); // black from the very first frame; the title fades in from it (T57)
const stats = createStats(0); // 0 = page-open time on the performance clock
const canvas = document.getElementById("game");
const { engine, scene } = createEngine(canvas);

// ?stats second line: draw calls, active triangles and stage chunks (under the fps overlay from createStats).
const renderInfo = (() => {
  if (!new URLSearchParams(location.search).has("stats")) return { begin() {}, frame() {}, setStage() {}, setShadows() {} };
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;top:72px;left:4px;z-index:10;padding:4px 6px;background:rgba(0,0,0,.55);color:#fff;font:11px/1.4 monospace;white-space:pre;pointer-events:none;border-radius:4px";
  document.body.appendChild(el);
  let last = 0, stageRef = null, shadowRef = null;
  return {
    setStage(s) { stageRef = s; },
    setShadows(s) { shadowRef = s; },
    // Babylon only resets its draw-call counter when told to (SceneInstrumentation does it); without this it
    // would add up every frame.
    begin() { if (engine._drawCalls) engine._drawCalls.fetchNewFrame(); },
    frame() {
      const now = performance.now();
      if (now - last < 250) return;
      last = now;
      const dc = engine._drawCalls ? engine._drawCalls.current : 0;
      const meshes = scene.getActiveMeshes().length;
      const c = stageRef ? stageRef.chunkCounts() : null;
      const d = stageRef && stageRef.decorCounts ? stageRef.decorCounts() : null;
      el.textContent = `draw calls ${dc || meshes}
meshes ${meshes}
triangles ${Math.round(scene.getActiveIndices() / 3)}` +
        (c ? `
chunks ${c.active}/${c.chunks} (built ${c.built})` : "") +
        (d ? `
decor 3D ${d.triangles} / ground ${d.ground} tris
billboards ${d.billboards}` : "") +
        (shadowRef ? (shadowRef.enabled() ? `
shadows high ${shadowRef.counts().mapSize}: ${shadowRef.counts().casters} casters, ${shadowRef.counts().receivers} receivers${shadowRef.counts().decor ? `, ${shadowRef.counts().decor} decor` : ""}` : `
shadows low (blob)`) : "");
    },
  };
})();

async function boot() {
  if (new URLSearchParams(location.search).get("model") === "bear") return bearViewer(); // T62 dev viewer: no game, no stage
  if (new URLSearchParams(location.search).get("model") === "gate") return gateViewer(); // T76 dev viewer
  if (new URLSearchParams(location.search).get("model") === "seal") return sealViewer(); // T139b dev viewer (Spoke 4's seal object)
  if (new URLSearchParams(location.search).get("model") === "house") return houseViewer(); // T83 dev viewer
  if (new URLSearchParams(location.search).get("model") === "hall") return houseViewer(true); // T85 dev viewer (the clock-tower hall)
  if (new URLSearchParams(location.search).get("model") === "npc") return npcViewer(); // T95 dev viewer (the village NPCs)
  if (new URLSearchParams(location.search).get("model") === "mikoy") return mikoyViewer(); // T123 dev viewer (dress / winter outfit)
  if (new URLSearchParams(location.search).get("model") === "wolf") return wolfViewer(); // T124 dev viewer (the Ice Wolf Guardian)
  if (new URLSearchParams(location.search).get("model") === "enemy") return enemyViewer(); // T149 dev viewer (the walker looks)
  if (new URLSearchParams(location.search).get("model") === "resident") return residentViewer(); // T150 dev viewer (the Dessert Town residents)
  if (new URLSearchParams(location.search).get("model") === "balloon") return balloonViewer(); // T154 dev viewer (the giant cotton-candy balloon)
  if (new URLSearchParams(location.search).get("model") === "puppupping") return puppuppingViewer(); // T158 dev viewer (Magic Puppupping, the Dessert Town villain)
  const sun = buildLight(scene, config.world);
  // T44: near real-time shadows (Graphics High) or the blob shadow only (Low). Saved choice, else High with an
  // automatic drop to Low (this session only) when the game runs below 30 fps for 8 s. ?gfx=high|low overrides.
  const storage = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const gfxParam = new URLSearchParams(location.search).get("gfx");
  const gfxForced = gfxParam === "high" || gfxParam === "low" ? gfxParam : null;
  const gfxSaved = loadGraphics(storage);
  let graphics = gfxForced || gfxSaved || "high";
  let autoLow = !gfxForced && !gfxSaved ? createFpsWatch({ minFps: 30, seconds: 8 }) : null;
  // T49: phones / small GPUs get a cheaper shadow pass (settings.js shadowProfile: 512 map, one-lookup filter, Mikoy as
  // one low-poly proxy, at most 10 casters); desktop keeps the 1024 map.
  const phone = isPhoneLike({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    coarsePointer: !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches),
    maxTextureSize: engine.getCaps().maxTextureSize,
  });
  const shadowOpts = shadowProfile(phone);
  const nearShadows = createNearShadows(scene, sun, { ...shadowOpts, natural: naturalShadowProfile(phone) }); // T143: + what a stage light block may ask for
  nearShadows.setEnabled(graphics === "high");
  renderInfo.setShadows(nearShadows);
  function setGraphics(g, save) {
    graphics = g;
    nearShadows.setEnabled(g === "high" && !(stage && stage.kind === "flight")); // T156: the sky flight has no real shadows (the balloon's blob only)
    if (stage && stage.kind === "flight" && stage.look) stage.look.setLow(g === "low");
    if (stage && stage.kind === "hub" && stage.look && stage.look.setMistLow) stage.look.setMistLow(g === "low"); // T145: fewer river wisps on Low
    if (castleRun) castleRun.look.setLow(g === "low"); // T161: half the castle's smoke on Low
    if (save) { saveGraphics(storage, g); autoLow = null; }
  }
  // T49: a lost WebGL context (mobile GPU reset, out of memory) drops to Low for this session (not saved); Babylon
  // restores the context and rebuilds its shaders and textures by itself.
  engine.onContextLostObservable.add(() => {
    if (graphics === "high") setGraphics("low", false);
    autoLow = null;
  });

  // ---- Player (built once, reused by every stage) ----
  const P = config.player;
  const half = P.height / 2;
  // `player` sits half a body above the feet (as the old capsule did); Mikoy's feet are at its bottom.
  const player = new TransformNode("player", scene);
  const mikoy = createMikoy(scene, { pose: new URLSearchParams(location.search).get("pose"), outfit: outfitOverride(location.search) || "dress" });
  mikoy.root.parent = player;
  mikoy.root.position.y = -half;
  // T44: Mikoy casts a near shadow. T49 phones: one low-poly proxy instead of her ~28 parts (one shadow-map draw).
  if (shadowOpts.mikoyProxy) shadowCaster(mikoyShadowProxy(scene, mikoy.root));
  else mikoy.root.getChildMeshes().forEach(shadowCaster);

  // Blob shadow
  const shadow = CreateDisc("shadow", { radius: config.world.shadowRadius, tessellation: 20 }, scene);
  const shadowMat = new StandardMaterial("shadowMat", scene);
  shadowMat.diffuseColor = Color3.Black();
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.specularColor = Color3.Black();
  shadowMat.alpha = config.world.shadowAlpha;
  shadowMat.backFaceCulling = false;
  shadow.material = shadowMat;
  shadow.rotation.x = Math.PI / 2;
  shadow.isPickable = false;

  // Only stage pieces are hit by rays (camera, shadow). Movement uses collision.js.
  const solid = (m) => !!(m.metadata && m.metadata.track);
  const pos = { x: 0, y: 0, z: 0 }; // feet position; the player node is half a body higher

  // ---- Camera ----
  const cam = new UniversalCamera("cam", new Vector3(0, 4, -5), scene);
  cam.fov = (config.camera.fov * Math.PI) / 180;
  cam.minZ = 0.1;
  cam.maxZ = 200;
  let camLook = new Vector3();
  let snapCamera = true;
  let areaYaw = { yaw: 0, target: 0 }; // T82: the area camera's horizontal turn (degrees)
  let camTurnIn = 0;
  let areaFocus = null; // T81: the fixed area camera's focus point (logic/camera.js)

  // ---- State ----
  const ctrl = createController(config);
  const loop = createLoop();
  const health = createHealth();
  const shooter = createShooter();
  const sparkles = createSparklePool(scene);
  const bolts = createBoltPool(scene, sparkles);
  const lockMarker = createLockMarker(scene);
  let gems = null; // gems of the loaded stage (state lives for the run, so respawns keep collected gems gone)
  let enemies = null; // walker enemies of the loaded stage (mushroom / sprout / stump)
  let animals = null; // decorative forest animals (bunny, fawn, owl, butterflies, fireflies)
  let platforms = null, rollers = null; // moving platforms and rolling-lane logs of the loaded stage
  let soggies = []; // T136b: the stage's soggy raft defs (each with its live state def.sog; logic/soggy.js)
  let drumDefs = [], drums = null; // T137: the spoke bounce drums (`drum: true` disc pieces) and their look (actors/hazards.js createDrums)
  let sealRun = null, sealView = null, archDoors = []; // T139: the seal state (logic/seals.js), their glow, the arch gate's door movers (`gate: true`)
  // T139b: the stage file's camera zones (rail stages: inside one the area-style follow camera takes over, logic/camera.js stepCameraZone),
  // the hand-over state, the zone camera's focus and its turn (degrees; turnable like the hub)
  let camZones = null, zoneCam = null, zoneFocus = null, zoneYaw = { yaw: 0, target: 0 };
  // T70: the forest boss fight (null in the other stages): rules, arena visuals, the bear, the trigger line.
  let boss = null, arena = null, bearActor = null, bossTrigger = null, bossStoryDone = false, bossStarting = false, bossEnd = 0; // T71: bossEnd = seconds of happy bear left before the end scenes (0 = not ending)
  // T128: the Ice Wolf trial on the Snow Mountain summit lake (null elsewhere and with ?wolfdemo): { WB (logic/wolfBoss.js), layout, lake, fight,
  // actor (the wolf model), arena (actors/boss/wolfArena.js), storyDone, starting, end (s of happy wolf left before the end scenes), done (the end
  // scenes are over: the wolf sits friendly, the gate works), cam (the fight camera state), knock (the knock-back push after a hit), startRound (dev),
  // breathWind (the whoosh level), friend, lock }
  let wolfRun = null;
  let botInput = null; // T128 (?stats drives only): fn(input) -> input
  let puppDemo = null; // T162 dev preview (?stage=candy-castle&dev&cp=arena&puppdemo[&act=2|3]): { PB, fight, arena, bot, act, freeze, speed, still, drive, startIn, events, results } in the theatre; no hearts, no story
  let wolfDemo = null; // T127 dev preview (?stage=snow&dev&cp=arena&wolfdemo): { layout, fight, arena, bot, wolf, freeze, startIn } on the summit lake; no hearts, no story
  let gateOpenNow = false, gateDoorT = 0, gateWalked = false; // T100: the north gate (collision rebuilt without the door slab, leaves swung to gateDoorT 0..1), gateWalked = she already walked through
  let woodView = null, woodRun = null, woodSpots = null, woodTime = 0; // T101: the quest trees (meshes, run state, their spots)
  let fishUi = null, fishRun = null, fishOn = false, fishSpot = null, fishCatchT = 0, fishMeterKeep = 0; // T102: the fishing minigame (overlay, logic run, spot on the bridge crest, seconds left of the "Dapat ikan!" moment, meter kept between visits)
  let pendingThanks = []; // T126: quests whose counter just filled; the giver's thanks play at once (playThanks)
  let villagers = null, talkIdx = -1; // T96: the village's walking NPCs; talkIdx = the villager in a dialog (-1 none: Mikoy cannot move while one is open)
  let icicleRun = null, icicleView = null, caveState = null; // T114: the cave's icicles (logic/icicles.js), their mesh, and the cave light { span, base, last, box }
  let crystalRun = null, crystalView = null, crystalSig = ""; // T113: the stage's crystal puzzles (logic/crystals.js), their meshes, and the collision signature the world was built for
  let snowRun = null, snowView = null, signList = null, signView = null, signTalk = false; // T116: the climb's snowballs (logic/snowballs.js) + meshes, the stage's sign posts + mesh, a sign dialog is open
  let windZones = null, windStreaks = null, windInfo = { look: 0, push: 0, sheltered: false, zone: -1, phase: "calm" }; // T112: the stage's wind zones (logic/wind.js), the streak mesh, and what the wind is doing now (debug)
  let pitFade = false; // T117: a pit fall is showing its fade (undone at the respawn or when the ride is reset)
  let keyGot = false; // T135: the spoke's key was picked up this run (recorded at the end gate)
  // T156: the balloon sky zone (stage kind "flight", candy-sky): { FL (logic/balloonFlight.js), BC (logic/balloonCourse.js), course, f (the flight),
  // look (world/sky/look.js), loop (its fixed step), cam (the flight camera state), phase ("intro" | "count" | "wait" | "fly" | "lost" | "end"),
  // hurtT / cheerT (Koy's pose), auto (?stats bot memo), hold }; null in every other stage
  let flight = null;
  // T161: Magic Puppupping's castle (stage candy-castle): { L (json.castle, the layout), look (world/dessert/castle.js), open (the keyhole door,
  // saved: progress dessert.castleDoor), seq ({ t, from, hold } while the 5 keys fly and the door swings: controls locked), asking (the
  // balloon's "go home?" question is open), hud (the touch buttons are hidden for the sequence) }; null in every other stage
  let castleRun = null;
  // T163: the Magic Show fight in the castle theatre (null elsewhere and with ?puppdemo): { PB (logic/puppuppingBoss.js), def (the stage file's arena),
  // fight, arena (actors/boss/puppuppingArena.js), targets (a Set of the fight's shot targets), storyDone, starting, end (unused since T166),
  // done (won: he flew away, the stage is empty with the replay mark, saved as progress dessert.castleDone), lost (the all-hearts-lost fade runs),
  // cam (the fight camera state), baseFov, knock (the push after a hit), startAct (dev &act=2|3), lock, zonesPrev (last frame's red zones: the
  // knock-back's source), hand (the drawn wand point: the balls leave there), ES (logic/puppuppingEscape.js), escape (T166: the escape scene
  // while it plays: { part "inside" | "toOutside" | "outside" | "end", t, total, ctx, top, view }, else null) }
  let puppRun = null;
  let hubRun = null; // T133: the Dessert Town hub rides ({ lift, ride: null | { kind: "bounce" | "slide", t, start }, drumT, squashT, hold }); null in the other stages
  let sledRide = null, sledView = null; // T111: the Snow Mountain sled (logic/sled.js ride state, actors/sled.js meshes); null in the other stages
  let bossDone = false, gateTimer = 0, gateUiOn = false; // T76: bossDone = the end scenes are over (the gate can be used); gateTimer = seconds of sparkles before the clear screen; gateUiOn = button + hint shown
  const barPoint = new Vector3();
  let progress;
  try { progress = createProgress(window.localStorage); } catch (e) { progress = createProgress(null); }
  const sfx = createSfx((() => { try { return window.localStorage; } catch (e) { return null; } })());
  const music = createMusic(sfx, import.meta.env.BASE_URL);
  // T78: the boss track is shared with the story ([music forest-boss]) and keeps playing through the fight; the stage music stays off meanwhile.
  const statLog = new URLSearchParams(location.search).has("stats") ? (t) => console.log(t) : null; // ?stats: console log for the headless checks
  const bossMusic = createBossMusic(sfx, import.meta.env.BASE_URL, statLog);
  const wolfMusic = createBossMusic(sfx, import.meta.env.BASE_URL, statLog, { track: "snow-boss", fallback: "forest-boss" }); // T128: the Ice Wolf trial (snow-boss.mp3 if the owner adds one)
  const castleMusic = createBossMusic(sfx, import.meta.env.BASE_URL, statLog, { track: "castle-boss", fallback: "forest-boss" }); // T163: the Magic Show (castle-boss.mp3 if the owner adds one)
  let bossMusicOn = false;
  // Browsers only allow sound after a tap / key press.
  for (const type of ["pointerdown", "keydown", "touchend"]) window.addEventListener(type, () => sfx.unlock(), { capture: true });
  // Soft tick on every menu button.
  document.getElementById("ui").addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".btn")) sfx.button(); });
  let wasJumping = false, wasAir = 0; // for the jump / land sounds
  let state = "title"; // "title" | "playing" | "paused" | "clear"
  let stage = null;
  // T145: the hub's chocolate river: polluted (green mist + the swirl tint) or clean (saved flag progress dessert.riverClean), with the
  // mist's Graphics Low detail. Live (the mist mesh is only switched on / off: no shader compile). True when a hub look took it.
  function applyRiverClean(clean) {
    if (!stage || stage.kind !== "hub" || !stage.look || !stage.look.setRiverClean) return false;
    stage.look.setMistLow(graphics === "low");
    stage.look.setRiverClean(clean === true);
    return true;
  }
  let yaw = 0;
  let checkpoint = -1; // -1 = the stage spawn point
  let shootHeld = false;
  let balloonAsk = false, takeoffHud = false, takeoffLog = []; // T157: the balloon's question is open; the take-off hid the touch buttons; its event log
  const safeGround = createSafeGround();
  let clockHold = false; // T120: ?stats shots only (debug.setGameTime holds the clock)
  let gameTime = 0; // seconds of unpaused play; drives the invulnerability timer
  let airTime = 0; // seconds since the feet last touched the ground (animation only)
  let hurtTime = 0, shootTime = 0; // remaining seconds of the hurt flinch / shoot pose
  const padEdges = createPadEdges();

  // ---- T66: ?dev test panel (testers only). Without ?dev: no panel code is loaded and nothing below changes. ----
  const devMode = isDevUrl(location.search);
  const devOpts = devMode ? loadDevOpts(storage) : defaultDevOpts(); // skipStory / invincible / fps
  let devPanel = null;
  if (devMode) {
    const { createDevPanel } = await import("./ui/devpanel.js");
    devPanel = createDevPanel({
      options: devOpts,
      onOptions: () => saveDevOpts(storage, devOpts),
      loadInfo: async (id) => { const j = await fetchStage(id); if (j && j.kind === "flight") return { checkpoints: (j.checkpoints || []).length }; if (j && j.kind === "hub") return { checkpoints: 0, spawns: Object.keys(assembleHub(j).spawns) }; const a = assembleStage(j); return { checkpoints: (a.checkpoints || []).length, wolf: !!a.wolfLake }; }, // T128: wolf = the Ice Wolf arena buttons; T133: spawns = the hub's spawn spots
      onGo: (id, spec) => {
        if (busy) return false;
        startStage(id, { skipStory: true, checkpoint: spec.checkpoint ?? -1, endZone: !!spec.endZone, rawId: id === "snow", wolfRound: spec.wolfRound || 1, spawn: spec.spawn || null });
        return true;
      },
      onUnlockAll: () => { unlockAll(progress); title.refresh(); },
      onQuest: (action) => devQuest(action), // T100
      onSpokes: (action) => { if (action === "riverPolluted" || action === "riverClean") return applyRiverClean(setDessertRiverClean(progress, action === "riverClean")) ? (action === "riverClean" ? "River clean (saved)" : "River polluted (saved)") : "Saved: the hub shows it next time"; // T145
        setAllSpokesDone(progress, action === "done"); if (stage && stage.kind === "hub" && stage.look) stage.look.setGlow(glowFlags(getDessertDone(progress), 0)); title.refresh(); return action === "done" ? "All 5 spokes marked done (their hub gates glow)" : "Spokes done + keys reset"; }, // T137e
      onDessertStory: (n) => { const v = setDessertStory(progress, n); applyBalloon(); return `Dessert story step ${v} (saved${stage && stage.kind === "hub" ? ", live in the hub" : ""})`; }, // T152: stars + talks follow at once (T154: the balloon too: step 5)
      onCastle: (action) => devCastleDoor(action === "open"), // T161: "Castle door shut / open" (saved; live in the castle)
      onCastleDone: (on) => devCastleDone(on), // T163: "Castle done / not done" (saved)
      onReset: () => {
        try { clearSaves(window.localStorage); } catch (e) { /* blocked storage */ }
        location.href = `${location.pathname}?dev`;
      },
      getFps: () => engine.getFps(),
      onClose: () => { if (state === "paused") hud.showPause(); else if (state === "title") title.setActive(true); },
    });
  }
  function openDev() {
    if (!devPanel || busy) return;
    if (state === "paused") hud.hidePause(); else title.setActive(false);
    devPanel.open();
  }

  // ---- Screens ----
  let snowFile = false; // T98: does stages/snow.json exist (the real Snow Mountain map)? probed at boot; false until then
  fetch(`${import.meta.env.BASE_URL}stages/snow.json`).then((r) => { snowFile = r.ok && /json/.test(r.headers.get("content-type") || ""); }).catch(() => {});
  let castleFile = false; // T161: does stages/candy-castle.json exist? (the sky flight's end loads it; else the old coming-soon menu)
  fetch(`${import.meta.env.BASE_URL}stages/${CASTLE_STAGE}.json`).then((r) => { castleFile = r.ok && /json/.test(r.headers.get("content-type") || ""); }).catch(() => {});
  const stageMusic = (id) => (id === CASTLE_STAGE ? "candy" : musicId(id)); // T161: the castle plays the Dessert Town music for now (T163 adds the boss music)
  const cpCounts = {}; // T79: checkpoint count per stage id (read from the stage file once)
  const title = createTitle({
    hasSnowMap: () => snowMapReady(progress, snowFile), // T98
    isUnlocked: (id) => isUnlocked(progress, id),
    // Start and a stage pick play from the beginning with the intro story and forget that stage's saved checkpoint (T66).
    onPlay: (id) => { if (busy) return; clearCheckpoint(progress, id); startStage(id); },
    // T79: Stages panel checkpoint jump: no intro story, saved for Continue, gems before the checkpoint already collected.
    onPlayAt: (id, cp) => { if (busy) return; startStage(id, { skipStory: true, checkpoint: cp, preCollect: true }); },
    // T147: the big Dessert Town stage button starts Dessert Town from scratch (no spoke done, no keys, the intro again, the river polluted, its
    // saved checkpoint gone), at the hub portal; the Hub / Spoke / checkpoint buttons keep the progress (onPlay / onPlayAt)
    onPlayFresh: (id) => { if (busy) return; resetDessert(progress); startStage(id); },
    // Owner 2026-12-31: "Hub - 5 spokes cleared": Dessert Town as if all 5 spokes were just finished (keys, glowing gates, story step 4: the gold
    // star over the elder, whose talk plays the balloon scene); river polluted, no sky / castle progress; at the hub portal
    onPlaySpokesDone: (id) => { if (busy) return; setDessertSpokesCleared(progress); startStage(id); },
    getCheckpointCount: async (id) => {
      if (!cpCounts[id]) cpCounts[id] = (assembleStage(await fetchStage(id)).checkpoints || []).length;
      return cpCounts[id];
    },
    getContinue: () => loadCheckpoint(progress),
    onContinue: () => {
      const c = loadCheckpoint(progress);
      if (c && !busy) startStage(c.stage, { skipStory: true, checkpoint: c.index, savedGems: c.gems, savedGemTotal: c.gemTotal }); // T80: gems restored; straight to the checkpoint, no intro story
    },
    onDev: devMode ? openDev : null,
    base: import.meta.env.BASE_URL,
  });
  const hud = createHud({
    max: health.max,
    onPause: () => pause(),
    onResume: () => resume(),
    onTitle: () => leaveToTitle(),
    isMuted: () => sfx.isMuted(),
    onToggleSound: () => sfx.toggleMuted(),
    getGraphics: () => graphics,
    onToggleGraphics: () => setGraphics(graphics === "high" ? "low" : "high", true),
    onDev: devMode ? openDev : null,
  });
  const story = createStory({ base: import.meta.env.BASE_URL, sfx, fader, shared: { "forest-boss": bossMusic, "snow-boss": wolfMusic, "castle-boss": castleMusic } });
  // T59: the scenes of a script (a missing / empty script = none). Never blocks the game: any problem is logged and skipped.
  async function playStory(id, startLine) {
    try {
      const script = await loadStory(id, import.meta.env.BASE_URL);
      if (!script.steps.length && !script.errors.length) return false;
      await story.play(script, { startLine });
      return true;
    } catch (e) {
      console.error("[Super Koy] story failed", e);
      return false;
    }
  }
  const clearScreen = createStageClear({
    onNext: () => { const n = nextStage(stage.id); if (n) { if (!busy) clearCheckpoint(progress, n); startStage(n); } else leaveToTitle(); },
    onTitle: () => { if (stage && stage.kind === "flight" && stage.returnTo) flightToHub(); else leaveToTitle(); }, // T156: the sky flight's clear menu goes back to Dessert Town
  });
  const skyCount = createCountdown(); // T156

  function setState(s) {
    state = s;
    document.body.classList.toggle("menu", s !== "playing");
  }

  function unloadStage({ keepMusic = false } = {}) {
    if (flight) { // T156: Koy out of the basket first (the look's dispose would take her node with it), the touch buttons back, the camera / shadows as before
      skyCount.cancel();
      player.parent = null; player.position.set(0, half, 0); player.rotation.set(0, 0, 0);
      flight = null;
      hud.setStickOnly(false);
      cam.minZ = 0.1;
      nearShadows.setEnabled(graphics === "high");
      shadow.scaling.setAll(1); shadowMat.alpha = config.world.shadowAlpha; blobAlpha = config.world.shadowAlpha;
      SEE_THROUGH.feetY = 0; SEE_THROUGH.radius = SKY_SEE.groundRadius; // T156b: the ground stages' see-through radius back
    }
    if (takeoffHud) { takeoffHud = false; hud.setStickOnly(false); } // T157: the touch buttons back (a quit to the title mid take-off; the zone hides them again itself)
    if (!keepMusic) music.stop(); // T137g: hub <-> spoke keeps the shared Dessert Town track (it resumes where it was)
    bossMusic.fadeOut(0.3); wolfMusic.fadeOut(0.3); castleMusic.fadeOut(0.3); bossMusicOn = false;
    if (enemies) { enemies.dispose(); enemies = null; }
    if (gems) { gems.dispose(); gems = null; }
    if (animals) { animals.dispose(); animals = null; }
    if (platforms) { platforms.dispose(); platforms = null; }
    if (rollers) { rollers.dispose(); rollers = null; }
    soggies = []; // T136b
    if (drums) { drums.dispose(); drums = null; } drumDefs = []; // T137
    if (sealView) { sealView.dispose(); sealView = null; } sealRun = null; archDoors = []; // T139
    if (arena) { arena.dispose(); arena = null; }
    if (wolfDemo) { wolfDemo.arena.dispose(); wolfDemo.wolf.dispose(); wolfDemo = null; } // T127
    if (puppDemo) { puppDemo.arena.dispose(); puppDemo = null; } // T162
    if (puppRun) { puppRun.arena.dispose(); puppRun = null; } // T163
    puppEscapeKeys(false); // T166
    if (wolfRun) { wolfRun.arena.dispose(); wolfRun.actor.dispose(); wolfRun = null; } // T128
    if (sledView) { sledView.dispose(); sledView = null; }
    sledRide = null; pitFade = false;
    hubRun = null; // T133
    if (castleRun && castleRun.hud) hud.setStickOnly(false); // T161: the touch buttons back (left mid-sequence)
    castleRun = null; // (its look goes with stage.dispose)
    if (bannerEl) { clearTimeout(bannerTimer); bannerEl.style.opacity = "0"; } // T135
    if (windStreaks) { windStreaks.dispose(); windStreaks = null; }
    windZones = null; sfx.wind(0);
    if (snowView) { snowView.dispose(); snowView = null; } // T116
    snowRun = null;
    if (signView) { signView.dispose(); signView = null; }
    signList = null; signTalk = false;
    if (crystalView) { crystalView.dispose(); crystalView = null; }
    crystalRun = null; crystalSig = "";
    if (icicleView) { icicleView.dispose(); icicleView = null; }
    if (caveState && caveState.base) applyCaveLight(caveState, 0); // T114: back to daylight (the lights outlive the stage)
    icicleRun = null; caveState = null; setSnowfallHidden(false);
    if (bearActor) { bearActor.dispose(); bearActor = null; }
    if (villagers) { villagers.dispose(); villagers = null; }
    if (woodView) { woodView.dispose(); woodView = null; }
    woodRun = null; woodSpots = null; hud.setTreeBars([]);
    if (fishOn) closeFishing();
    fishSpot = null; hud.setFishMark(null);
    talkIdx = -1; pendingThanks = []; // T126: thanks not played yet stay "done" (talking to the giver thanks it)
    gateOpenNow = false; gateDoorT = 0; gateWalked = false;
    hud.setQuests(null);
    boss = null; bossTrigger = null; bossStarting = false; bossEnd = 0; bossDone = false; gateTimer = 0;
    hud.hideBossBar();
    gateUi(false);
    bolts.clear();
    sparkles.clear();
    lockMarker.hide();
    if (stage) { stage.dispose(); stage = null; renderInfo.setStage(null); }
    scene.fogMode = 0; // no mist on the menus (Scene.FOGMODE_NONE)
    wasJumping = false; wasAir = 0;
    player.setEnabled(false);
    shadow.setEnabled(false);
  }

  function toTitle(message) {
    unloadStage();
    hud.hidePause();
    hud.hide();
    clearScreen.hide();
    setState("title");
    title.show(message);
    music.start("title"); // T58: title music (waits for the first tap if the audio context does not exist yet)
  }

  // ---- T57: fades. Timings are logged with ?stats. ----
  const FADE_MS = 700;
  const logT = new URLSearchParams(location.search).has("stats") ? (m) => console.log(`[Super Koy] t=${Math.round(performance.now())}ms ${m}`) : () => {};
  const nextFrames = (n) => new Promise((resolve) => { const f = () => (--n <= 0 ? resolve() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  let busy = false; // a fade / load is running: taps on the menus are ignored meanwhile

  // T67: the page opens black with "Tap to play". The first tap / click / key / pad A unlocks the audio and (touch only)
  // asks for full screen inside the gesture; then the title fades in with its music.
  async function bootTitle() {
    await createSplash({
      onGesture: (e) => {
        sfx.unlock();
        if (e && e.pointerType && e.pointerType !== "mouse") requestFullscreenLandscape(e.type);
        logT(`boot: tap (${e && e.type}), audio ${sfx.getContext() ? sfx.getContext().state : "none"}`);
      },
    }).wait();
    toTitle();
    await title.ready();
    logT("boot: title ready, fade in");
    await fader.fadeIn(FADE_MS);
    logT("boot: title visible");
  }

  // Pause -> title, stage clear -> title: fade to black, unload, show the title, fade in.
  async function leaveToTitle(message) {
    if (busy) return;
    busy = true;
    logT("leave: fade out");
    await fader.fadeOut(FADE_MS);
    toTitle(message);
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
    logT("leave: title visible");
  }

  // fromBlack: the screen is already black (the ?stage= direct load), so skip the fade out.
  // checkpoint: 0-based index to start at (-1 = the stage start). endZone: start ~12 m before the goal (dev only).
  // skipStory: no intro scenes (Continue and the dev jumps; the dev Skip story option also skips them).
  let iceMap = null; // T109: surface lookup of the stage's ice ribbons (logic/ice.js), null when it has none
  let climbCam = false; // T110: this stage's file says "climbCamera": true (rail camera looks up while the path climbs, logic/camera.js)
  let fallFree = false; // T108: this stage's file says "fallCostsHeart": false (falling = back to the last safe spot, hearts unchanged); T131: no stage does any more
  let gemsGot = new Set(); // T80: indices of the gems collected this run
  async function startStage(id, { fromBlack = false, checkpoint: startCp = -1, endZone = false, skipStory = false, preCollect = false, savedGems = null, savedGemTotal = 0, rawId = false, lastCp = false, wolfRound = 1, spawn = null, banner = null, lightGate = 0, castleSpot = null, puppAct = 1, castleReplay = false } = {}) { // T133: spawn = a hub spawn name ("portal", "t2", "gate3", ...); T135: banner = a short line shown after the fade in; T137e: lightGate = the spoke number whose hub gate lights up (one-time burst) after the fade in
    if (busy) return;
    if (!rawId) id = resolveStageId(progress, id, snowFile); // T98: Snow Mountain = the village until the real map is unlocked (T108 rawId: ?stage=snow and the ?dev panel load stages/snow.json directly)
    busy = true;
    title.setActive(false); // T148: the title menu stops listening now, so Enter reaches the intro story (it ate Enter before; title.show opens it again)
    if (!fromBlack) {
      logT("start: fade out");
      music.fadeOut(FADE_MS / 1000);
      await fader.fadeOut(FADE_MS); // title music fades with the screen
      if (!skipStory && !devOpts.skipStory && introWanted(id, dessertIntroSeen(progress))) { // T135: Dessert Town's intro on the first hub visit only, never for a spoke
        logT("start: story");
        if (await playStory(`${id}-intro`) && id === "candy") markDessertIntroSeen(progress); // T59: intro scenes (if the script has any); ends on black
      }
    }
    fader.showLoading(true);
    logT("start: loading");
    let data;
    try {
      data = await fetchStage(id);
    } catch (e) {
      toTitle("Coming soon!");
      fader.showLoading(false);
      await nextFrames(2);
      await fader.fadeIn(FADE_MS);
      busy = false;
      return;
    }
    LIGHT_FX.dapple = data.dapple !== false; // T108 pass 2: the snow stage has no dappled leaf light
    climbCam = data.climbCamera === true; // T110
    cam.maxZ = climbCam ? 420 : 200; // T110: the cliff top looks down on the frozen lake far away (the haze hides the rest)
    fallFree = data.fallCostsHeart === false; // T108 (T131: the owner wants every fall to cost a heart; snow.json no longer sets it)
    const keepMusic = music.id() !== null && music.id() === stageMusic(id); // T137g: same track (Dessert Town hub <-> spokes): keep it (T161: and the castle)
    unloadStage({ keepMusic });
    // Music starts loading now (silent, held) while the stage builds. Without an audio context yet (no tap so far) it
    // would only wait for one, so it is not waited for.
    const musicLoad = music.start(stageMusic(id), { hold: true }); // T137g: musicId maps the spokes to Dessert Town's track
    const musicReady = sfx.getContext() ? musicLoad : null;
    title.hide();
    clearScreen.hide();
    hud.hidePause();
    if (data.kind === "flight") { await startFlightStage(id, data, { startCp, endZone, savedGems, savedGemTotal, musicReady }); return; } // T156: the balloon sky zone
    stage = buildStage(scene, data, config.player);
    if (id === "village") { fishMeterKeep = 0; resetVillageQuests(progress); } // owner 2026-12-16: every village start is a fresh visit (elder talk + quests again, Koy in her dress)
    applyOutfit(); // T123: dress / winter jacket for this stage (every route into a stage comes through here)
    iceMap = stage.kind === "area" || stage.kind === "hub" ? null : createSurfaceMap(stage.pieces); // T109: slippery ice ribbons (null = none)
    areaYaw = { yaw: 0, target: 0 }; camTurnIn = 0; // T82: a stage starts looking north
    renderInfo.setStage(stage);
    const areaCam = stage.kind === "area" || stage.kind === "hub"; // T133: the hub uses the area camera (HUB_CAMERA preset)
    cam.fov = (((areaCam && stage.camera && stage.camera.fov) || (stage.kind === "hub" ? HUB_CAMERA.fov : areaCam ? AREA_CAMERA.fov : config.camera.fov)) * Math.PI) / 180; // T81: area stages have their own field of view
    applyTheme(stage.theme, scene);
    applyStageLight(scene, stage.theme.light, data.naturalLight || null, nearShadows); // T143: the stage file's naturalLight block (or today's values back)
    sparkles.setColor(stage.theme.gem);
    placeCheckpointPillars(stage);
    enemies = createEnemies(scene, stage.enemyDefs, sparkles, (x, z, y) => stage.world.groundHeight(x, z, y) > y - 0.5, stage.theme);
    soggies = attachSoggies(stage.moverDefs); // T136b: before the platforms are drawn (they read def.sog)
    platforms = createMovingPlatforms(scene, stage.moverDefs, stage.theme);
    rollers = createRollers(scene, stage.rollerDefs, stage.theme, sparkles);
    drumDefs = (stage.pieces || []).filter((p) => p.drum); // T137: before the shader warm-up (the drum material)
    drums = drumDefs.length ? createDrums(scene, drumDefs) : null;
    { // T139: the seals (every load starts with them dark and the gate shut) and their glow (before the shader warm-up: its material)
      const sd = sealDefs(stage.pieces);
      sealRun = sd.length ? createSeals(sd) : null;
      sealView = sealRun ? createSealGlow(scene, sd, { ring: data.ruins && data.ruins.gate ? sealRingSpots(data.ruins.gate) : null }) : null; // T139b: + the gate's ring
      archDoors = stage.moverDefs.filter((d) => d.gate);
      for (const d of archDoors) d.open = 0;
    }
    if (data.castle) { // T161: the castle's look (everything drawn: the stage's pieces are barriers), its door as saved; before the shader warm-up
      const built = stage, { buildCastleLook } = await import("./world/dessert/castle.js");
      if (stage !== built) { busy = false; return; }
      const look = buildCastleLook(scene, data, { low: graphics === "low", testMarks: new URLSearchParams(location.search).has("stats") });
      const dispose0 = stage.dispose;
      stage.dispose = () => { look.dispose(); dispose0(); };
      castleRun = { L: data.castle, look, open: getCastleDoor(progress), seq: null, asking: false, hud: false, talking: false };
      look.setDoor(castleRun.open);
      const doneSaved = getCastleFlag(progress, "castleDone"); // T163: the Magic Show won: the cauldron clean, the balloon untied (else his ribbon ties it)
      const castleDone = doneSaved && !castleReplay; // replay (T166: the replay point's "again?" question, or dev &cp=arena): the show runs again as the first time (saved flags kept)
      look.setRibbon(!doneSaved);
      if (castleDone) look.setClean(true);
      look.setReplayMark(castleDone); // T166: he flew away: the empty stage's glowing star = the replay point
      applyCastleWorld();
      const q = new URLSearchParams(location.search);
      if (q.has("puppdemo") && data.arena) { // T162 dev preview: the Magic Show fight played by a scripted bot (built here, before the shader warm-up)
        const [{ createPuppArena, createPuppDemoBot }, PB] = await Promise.all([import("./actors/boss/puppuppingArena.js"), import("./logic/puppuppingBoss.js")]);
        if (stage !== built) { busy = false; return; }
        const fight = PB.createPuppBoss(data.arena), act = Number(q.get("act")) === 2 || Number(q.get("act")) === 3 ? Number(q.get("act")) : 1;
        puppDemo = { PB, fight, act, arena: createPuppArena(scene, data.arena, { sparkles, castle: look, seats: Array.isArray(data.seats) ? data.seats : [] }), bot: createPuppDemoBot(fight), freeze: false, still: false, speed: 1, startIn: 1.5, events: [], results: [] };
      } else if (data.arena) { // T163: the real Magic Show (everything built here, before the shader warm-up; the fight pieces hidden until it starts)
        const [{ createPuppArena }, PB, ES] = await Promise.all([import("./actors/boss/puppuppingArena.js"), import("./logic/puppuppingBoss.js"), import("./logic/puppuppingEscape.js")]);
        if (stage !== built) { busy = false; return; }
        const A = data.arena, fight = PB.createPuppBoss(A);
        puppRun = {
          PB, ES, def: A, fight, arena: createPuppArena(scene, A, { sparkles, castle: look, seats: Array.isArray(data.seats) ? data.seats : [] }), targets: new Set(fight.targets),
          storyDone: false, starting: false, end: 0, done: castleDone, lost: false, cam: null, baseFov: cam.fov, knock: { x: 0, z: 0, t: 0 },
          startAct: puppAct === 2 || puppAct === 3 ? puppAct : 1, lock: null, zonesPrev: [], hand: { x: 0, y: 0, z: 0 },
          clue: 0, // T165: the act whose clue box is open (0 none)
          escape: null, // T166: the escape scene while it plays
        };
        // (later visits, castleDone: he is gone; the arena stays hidden: an empty stage, the clean cauldron, no strings; the replay mark is on)
      }
    }
    camZones = stage.kind !== "area" && stage.kind !== "hub" && Array.isArray(data.cameraZones) && data.cameraZones.length ? data.cameraZones : null; // T139b
    zoneCam = null; zoneFocus = null;
    animals = createAnimals(scene, stage.animalDefs, { rail: stage.rail, pieces: stage.pieces });
    if (stage.kind === "hub" && getCastleFlag(progress, "castleDone") && !getCastleFlag(progress, "castleHome")) { banner = banner || RIVER_BANNER; setCastleFlag(progress, "castleHome", true); } // T163: the first hub visit after the Magic Show
    if (stage.kind === "hub") { hubRun = { lift: createLift(stage.hub.lift), ride: null, drumT: 0, squashT: 99, hold: false }; stage.look.setGlow(glowFlags(getDessertDone(progress), lightGate)); applyRiverClean(getDessertRiverClean(progress)); applyBalloon(); } // T154: the balloon from story step 5; T133; T137e: the finished spokes' gates glow (the one lighting up now waits for its burst)
    keyGot = false; // T135: the spoke key waits again on every load
    if (stage.kind === "area" && data.npcRoutes) villagers = createVillagers(scene, data.npcRoutes, { shadowMat }); // T96: before the shader warm-up below (the skinned variant)
    if (stage.kind === "hub" && stage.hub.residents && stage.hub.residents.length && new URLSearchParams(location.search).get("residents") !== "0") { // T151: the Dessert Town residents (same interface as the villagers: talk, collision, debug), before the shader warm-up (dev ?residents=0: none, for before / after numbers)
      const built = stage, { createHubResidents } = await import("./world/dessert/hubResidents.js");
      if (stage !== built) { busy = false; return; }
      villagers = createHubResidents(scene, stage.hub.residents);
    }
    if (stage.kind === "area") { // T101: the quest trees + bundles (2 meshes, hidden) are built here, before the shader warm-up
      const land = stage.areaBounds.rects.find((r) => r.name === "landing");
      const mat = scene.getMaterialByName("matVillageOpaque");
      if (land && mat) { woodSpots = woodTreeSpots(land, stage.areaBounds.angle); woodView = buildWoodTrees(scene, mat, woodSpots); }
    }
    if (stage.kind === "area") { // T102: the fishing spot = the middle of the bridge deck (bridge frame: t from the village edge R to the landing's start)
      const land = stage.areaBounds.rects.find((r) => r.name === "landing"), an = stage.areaBounds.angle;
      const t = land ? (stage.areaBounds.radius + land.t0) / 2 : 0;
      const x = Math.sin(an) * t, z = Math.cos(an) * t;
      fishSpot = land ? { x, y: Math.max(0, stage.world.groundHeight(x, z, 4)), z } : null;
    }
    if (stage.kind === "area") { gateWalked = false; refreshQuestHud(); applyGate(false); refreshWood(); } // T100: quest list + the gate as saved
    let preGems = preCollect && startCp >= 0 && stage.checkpoints[startCp] ? gemsBeforeCheckpoint(stage.gemDefs, stage.rail, stage.checkpoints[startCp]) : []; // T79
    // T80: Continue restores the gems saved with the checkpoint (ignored when the stage's gem count changed).
    if (savedGems && startCp >= 0 && stage.checkpoints[startCp] && savedGemTotal === stage.gemDefs.length) preGems = savedGems;
    gemsGot = new Set(preGems);
    if (preCollect && startCp >= 0 && stage.checkpoints[startCp]) saveCheckpoint(progress, id, startCp, preGems, stage.gemDefs.length); // T79 jump: saved for Continue
    gems = createGems(scene, stage.gemDefs, stage.theme, (g, y) => { const gi = stage.gemDefs.indexOf(g); if (gi >= 0) gemsGot.add(gi); sparkles.burst(g.x, y, g.z, 10); sfx.gem(); }, preGems);
    // T111: the sled of the Snow Mountain (built here, before the shader warm-up below): at its pad, obstacles standing
    const assembled = Array.isArray(data.sections) && data.version === 2 ? assembleStage(data) : null;
    const sledDef = assembled ? assembled.sled : null;
    windZones = assembled && assembled.wind ? assembled.wind : null; // T112: wind zones; the streaks are built here too (before the shader warm-up)
    if (windZones) { windStreaks = buildWindStreaks(scene); windStreaks.enableForWarm(); }
    { // T116: the climb's rolling snowballs and the wooden sign posts (before the shader warm-up; both use materials the snow decor already made)
      const snowMat = scene.getMaterialByName("matVillageSnow"), woodMat = scene.getMaterialByName("matVillageWood");
      if (assembled && assembled.snowballs && snowMat) { snowRun = createSnowballRun(assembled.snowballs); snowView = buildSnowballView(scene, snowRun, snowMat); snowView.enableForWarm(); }
      if (assembled && assembled.signs && woodMat) { signList = assembled.signs; signView = buildSigns(scene, signList, woodMat); }
      else if (stage.returnTo && Array.isArray(data.signs) && data.signs.length) { signList = data.signs; signView = buildSigns(scene, signList, null, "dessert"); } // T137e: the dessert signs of a spoke (stage file "signs")
      else if (stage.kind === "hub" && stage.hub.signs && stage.hub.signs.length) { signList = stage.hub.signs; signView = buildSigns(scene, signList, null, "dessert"); } // T137f: the name signs at the 5 hub gates (hubPlan.js hubSigns)
    }
    if (assembled && assembled.crystals) { crystalRun = createCrystalRun(assembled.crystals); crystalView = buildCrystalView(scene, crystalRun); crystalView.enableForWarm(); } // T113: before the shader warm-up
    { // T114: the crystal ice cave of the Snow Mountain: the hazard icicles (before the shader warm-up) and the cave light's base values
      const span = stage.kind === "area" || data.cave !== true ? null : caveSpan(stage.rail, stage.checkpoints);
      if (span) {
        icicleRun = createIcicleRun(layoutIcicles(stage.rail, span)); icicleView = buildIcicleView(scene, icicleRun); icicleView.enableForWarm();
        caveState = { span, f: -1, base: null, box: railBox(stage.rail, span.t0 - 60, span.t1 + 60, 70) };
      }
    }
    if (sledDef) { sledRide = createRide(sledDef); sledView = createSledView(scene, sledDef); sledView.reset(padPoint(sledRide)); }
    // T70: the boss arena at the end of the forest (a stage file with an "arena" entry). Built here, before the shader
    // warm-up below, so nothing compiles during the fight.
    if (data.arena && !data.castle && stage.checkpoints.length) { // (T161: the castle's "arena" is the Puppupping fight's def, not the bear's)
      const [{ createBear }, { arenaLayout, createArena }] = await Promise.all([import("./actors/boss/bear.js"), import("./actors/boss/arena.js")]);
      if (!stage) { busy = false; return; }
      const cp = stage.checkpoints[stage.checkpoints.length - 1]; // the arena's entrance checkpoint (last in the file)
      const layout = arenaLayout(cp, closestOnRail(stage.rail, cp).tangent, data.arena);
      bearActor = createBear(scene);
      arena = createArena(scene, layout, { bear: bearActor, sparkles });
      boss = createBoss(layout.boss);
      bossTrigger = layout.trigger;
      bossStoryDone = false; // T79: the boss story plays at the first fight of every stage load, however the stage was started
      bossStarting = false;
      bossEnd = 0;
      bossDone = false;
    }
    // T127 dev preview: the Ice Wolf trial on the summit lake, played by a scripted bot (built here, before the shader warm-up)
    if (assembled && assembled.wolfLake && new URLSearchParams(location.search).has("wolfdemo")) {
      const [{ createWolf }, { createWolfArena, createWolfDemoBot }, { wolfArenaLayout }, WB] = await Promise.all([import("./actors/boss/wolf.js"), import("./actors/boss/wolfArena.js"), import("./world/setpieces/wolfLake.js"), import("./logic/wolfBoss.js")]);
      if (!stage) { busy = false; return; }
      const layout = wolfArenaLayout(assembled.wolfLake, data.wolfArena);
      const wolf = createWolf(scene), fight = WB.createWolfBoss(layout.def);
      wolfDemo = { WB, layout, fight, wolf, arena: createWolfArena(scene, layout, { wolf, sparkles }), bot: createWolfDemoBot(fight), freeze: false, speed: 1, startIn: 1.5, events: [] };
    }
    // T128: the real Ice Wolf trial on the summit lake (everything built here, before the shader warm-up, hidden until the fight starts)
    if (assembled && assembled.wolfLake && !wolfDemo && stage.checkpoints.length) {
      const [{ createWolf }, { createWolfArena }, { wolfArenaLayout }, WB] = await Promise.all([import("./actors/boss/wolf.js"), import("./actors/boss/wolfArena.js"), import("./world/setpieces/wolfLake.js"), import("./logic/wolfBoss.js")]);
      if (!stage) { busy = false; return; }
      const layout = wolfArenaLayout(assembled.wolfLake, data.wolfArena);
      const actor = createWolf(scene), fight = WB.createWolfBoss(layout.def);
      // the friendly sit after the fight: beside the path to the far opening, facing back across the lake (lake-local x -6.5, z 12.5)
      const fp = layout.toWorld({ x: -6.5, z: 12.5 }), fl = layout.toWorld({ x: 0, z: 4 });
      wolfRun = {
        WB, layout, lake: assembled.wolfLake, fight, actor, arena: createWolfArena(scene, layout, { wolf: actor, sparkles }),
        storyDone: false, starting: false, end: 0, done: false, cam: null, knock: { x: 0, z: 0, t: 0 }, startRound: Math.max(1, Math.min(4, wolfRound | 0 || 1)),
        breathWind: 0, lock: null, friend: { x: fp.x, z: fp.z, heading: Math.atan2(fl.x - fp.x, fl.z - fp.z) },
      };
    }
    player.setEnabled(true);
    refill(health);
    hud.setHearts(health.hearts);
    hud.setGems(gems.found(), gems.total()); // new run: back to 0 / M (T79: or the pre-collected number)
    hud.show();
    gameTime = 0;
    // T126: the shot cooldown is kept in game-clock seconds (shooter.readyAt); the clock restarts at 0 here, so a readyAt left from the
    // previous stage (its clock at e.g. 600 s) blocked every shot of the new stage until the new clock caught up (shoot "dead" after Next).
    Object.assign(shooter, createShooter());
    for (const d of soggies) resetSoggy(d.sog); // T136b: the soggy raft afloat again
    stage.world.update(0); // moving platforms back to their start
    const nCp = stage.checkpoints.length;
    if (lastCp) startCp = nCp - 1; // T127 dev: &cp=arena = the last checkpoint
    if (!(startCp >= 0 && startCp < nCp)) startCp = -1; // a saved index the stage no longer has: the stage start
    checkpoint = startCp;
    for (let i = 0; i <= startCp; i++) stage.checkpoints[i].setLit(true); // Continue / jump: the checkpoint is lit
    yaw = 0;
    player.rotation.y = 0;
    if (endZone) {
      const e = boss || wolfRun ? stage.checkpoints[nCp - 1] : stage.goal ? endZonePoint(stage.rail, stage.goal, 12) : stage.spawn; // T81: an area stage has no goal: the spawn // T70: with an arena, at its entrance
      resetSafeGround(safeGround);
      respawnAt({ x: e.x, y: e.y + 0.6, z: e.z });
      if (startCp < 0 && nCp) checkpoint = nCp - 1; // falling there comes back at the last checkpoint, not the stage start
    } else if (startCp >= 0) respawn(startCp);
    else respawn(-1);
    faceAlongRail(); // spawn facing follows the rail (m2a-test starts along +x)
    if (castleRun && castleSpot) { // T161 dev: &cp=door (in front of the keyhole door) / &cp=arena (on the theatre's stage floor), facing north
      const L = castleRun.L, sp = castleSpot === "door" ? doorFront(L) : { x: L.arenaSpot.x, y: 2 * L.stage.step, z: L.arenaSpot.z };
      resetSafeGround(safeGround);
      respawnAt(sp);
      yaw = 0; player.rotation.y = 0;
    }
    if (stage.kind === "hub") { // T133: a named hub spawn (dev ?spawn= / the dev panel; later the spoke gates), facing its own way; the camera looks the same way
      const sp = (spawn && stage.spawns[spawn]) || stage.spawn;
      resetSafeGround(safeGround);
      respawnAt(sp);
      yaw = sp.yaw || 0; player.rotation.y = yaw;
      areaYaw = { yaw: (yaw * 180) / Math.PI, target: (yaw * 180) / Math.PI };
      saveCheckpoint(progress, stage.id, 0); // T135: the hub has no checkpoints: this "last place" makes Continue start the hub at its portal
    }
    if (crystalRun) { solveBefore(crystalRun, stage.rail, pos); applyCrystalWorld(); } // T113: puzzles behind the start (a checkpoint jump / the end zone) count as solved; a fresh run has none
    else if (wolfRun) applyCrystalWorld(); // T128: the same world rebuild (the lake seal and the fight pieces)
    stage.update(pos.x, pos.z);
    // T49: compile every shader this run can need (stage chunk kinds, decor, actors, gems, bolts, shadow casters; High
    // and Low share them) while the menu is still up, so nothing compiles during play.
    const loading = stage;
    // Animals are built when Mikoy comes near: build one of each kind now so their shaders are compiled too (the far
    // ones are dropped again by the update at her spawn; the shared templates stay).
    if (animals) {
      const kinds = new Set();
      for (const a of animals.list) if (!kinds.has(a.kind)) { kinds.add(a.kind); animals.update(0, a.x, a.z); }
      animals.update(0, pos.x, pos.z);
    }
    const samples = [];
    try {
      for (const p of stage.kind === "area" || stage.kind === "hub" ? [] : chunkSamplePieces(stage.pieces)) { // T81: an area stage has no chunks
        const built = buildPiece(scene, p, stage.theme, -1, {});
        for (const m of Array.isArray(built) ? built : [built]) {
          if (!m) continue;
          m.setEnabled(false);
          m.isPickable = false;
          shadowReceiver(m); // chunk meshes are receivers: same shader as theirs
          samples.push(m);
        }
      }
    } catch (e) { console.warn("[Super Koy] shader warm-up sample failed", e); }
    const warm = await warmShaders(scene, { shadows: nearShadows, samples });
    if (new URLSearchParams(location.search).has("stats")) console.log(`[Super Koy] shaders warmed: ${warm.checks} checks in ${warm.ms} ms${warm.pending ? ` (${warm.pending} not ready)` : ""}`);
    if (stage !== loading) { busy = false; return; } // the player left during the warm-up
    // The music loads in parallel with the build above; wait for it (at most 8 s, and not at all when there is no audio
    // context yet, e.g. a direct ?stage= load before any tap), then show the first frame and fade in.
    if (musicReady) await Promise.race([musicReady, new Promise((r) => setTimeout(r, 8000))]);
    if (stage !== loading) { busy = false; return; }
    if (castleRun && puppRun && !getCastleFlag(progress, "castleArrived") && !devOpts.skipStory && !castleSpot && startCp <= 0) { // T163: the arrival scene at the castle dock (first visit), on the black screen
      fader.showLoading(false);
      logT("start: castle arrival scene");
      if (await playStory("candy-castle-arrival")) setCastleFlag(progress, "castleArrived", true); // (after it her ribbon ties the balloon: shown since the load)
      if (stage !== loading) { busy = false; return; }
    }
    setState("playing");
    await nextFrames(3); // let a real frame of the stage render under the black
    logT("start: ready");
    fader.showLoading(false);
    music.play();
    await fader.fadeIn(FADE_MS);
    busy = false;
    logT("start: fade in done");
    if (banner && stage === loading) showBanner(banner);
    if (lightGate && stage === loading && stage.kind === "hub") setTimeout(() => { if (stage === loading && stage.kind === "hub") lightGateUp(lightGate); }, 1300); // T137e // T135: "Key N found!" / "Back to Dessert Town" on the way back from a spoke
  }

  // Pillars stand ~2 m beside the path (on the side the checkpoint point already leans to, left of the
  // rail when it is on the centre line), so they never sit on the player's route or respawn spot.
  // T142b: and they are solid (pieces.js totemSpot / totemPiece): their colliders join the stage's pieces (a new array: a raw-pieces stage's
  // array is its file's; every later world rebuild keeps them) and the world is rebuilt once here (she walked through a totem on a wide path).
  function placeCheckpointPillars(st) {
    if (!st.checkpoints.length || st.kind === "area" || st.kind === "hub") return;
    const totems = st.checkpoints.map((c) => {
      const spot = totemSpot(c, st.rail);
      c.placeBeside(spot.nx, spot.nz, TOTEM_DIST);
      return totemPiece(spot);
    });
    st.pieces = st.pieces.concat(totems);
    st.world = createWorld({ player: config.player, pieces: st.pieces.concat(gatePieces(st.goal)), movers: st.moverDefs });
  }

  function pause() {
    if (state !== "playing" || talkIdx >= 0 || fishOn || balloonAsk) return; // T96: not while a villager talks (T102: nor while fishing: Selesai / Esc closes it; T157: nor while the balloon asks)
    if (castleRun && castleRun.asking) return; // T161: nor while the castle's balloon asks
    if (flight && flight.phase === "intro") return; // T156: not while the instructions are open (Lanjut closes them)
    if (flight && flight.phase === "count") { skyCount.cancel(); flight.phase = "wait"; } // T156: the 3-2-1 starts again after Resume
    setState("paused");
    music.fadeOut();
    bossMusic.pause(); wolfMusic.pause(); castleMusic.pause();
    hud.showPause();
  }
  function resume() {
    if (state !== "paused") return;
    hud.hidePause();
    takeShootPress(); // drop a Shoot tap made while paused (T39 review)
    setState("playing");
    if (bossMusicOn) { bossMusic.resume(); wolfMusic.resume(); castleMusic.resume(); } else music.resume();
    if (flight && flight.phase === "wait") beginFlightCountdown(); // T156
  }

  // Esc toggles pause while playing (the pause menu handles Esc itself while it is open).
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" && state === "playing") { e.preventDefault(); if (fishOn) closeFishing(); else pause(); }
  });

  function respawn(index) {
    const c = (index >= 0 && stage.checkpoints[index]) || stage.spawn;
    resetSafeGround(safeGround);
    respawnAt({ x: c.x, y: c.y, z: c.z });
  }

  // Puts the feet at p (a little above, so they settle onto the floor) and clears motion.
  function respawnAt(c) {
    if (pitFade) { pitFade = false; fader.fadeIn(300); } // T117: teleported while the pit fade was up
    if (sledRide && sledRide.phase === "riding") { resetRide(sledRide); sledView.reset(padPoint(sledRide)); } // T111: teleported off the sled: the sled goes back to its pad
    else if (sledRide && sledRide.phase !== "ready" && c.y > padPoint(sledRide).y - 3) { resetRide(sledRide); sledView.reset(padPoint(sledRide)); } // T111: back at / above the start of the lane (Continue, checkpoint 2, a fall in the climb): the sled waits at the pad again
    pos.x = c.x; pos.y = c.y + 0.05; pos.z = c.z;
    player.position.set(c.x, pos.y + half, c.z);
    ctrl.vx = ctrl.vy = ctrl.vz = 0;
    ctrl.jumping = false;
    airTime = hurtTime = shootTime = 0;
    snapCamera = true;
  }

  // Result of hit()/fall(): at 0 hearts the player comes back at the checkpoint with full hearts.
  // A fall that leaves hearts ("respawn") returns to the last safe ground, facing along the rail.
  // Turn Mikoy to face along the rail at her current position.
  function faceAlongRail() {
    const t = closestOnRail(stage.rail, pos).tangent;
    if (Math.hypot(t.x, t.z) > 0.01) { yaw = Math.atan2(t.x, t.z); player.rotation.y = yaw; }
  }

  function applyHealthResult(result) {
    if (result === "depleted" && puppRun && puppFighting()) { hud.setHearts(health.hearts); puppAllLost(); return; } // T163: fade -> the theatre entrance, full hearts, Act 1 again
    if (result === "depleted") refill(health);
    if (result === "depleted" && boss && (boss.phase === "fence" || boss.phase === "open" || boss.phase === "rebuild")) resetBoss(boss); // T70: the fight waits until she crosses the trigger line again
    if (result === "depleted" && wolfRun && wolfFighting()) { // T128: back to round 1, waiting at the lake edge (no story again); she comes back at the arena checkpoint
      wolfRun.WB.resetWolfBoss(wolfRun.fight);
      wolfRun.knock.t = 0; wolfRun.cam = null; wolfRun.startRound = 1; wolfRun.breathWind = 0;
      if (statLog) statLog("[wolf] all hearts lost: the trial waits at round 1");
    }
    if (result === "depleted" || result === "respawn") {
      const sp = result === "respawn" ? safePoint(safeGround) : null;
      if (sp) {
        respawnAt(sp);
        faceAlongRail();
      } else {
        respawn(checkpoint);
      }
      grantInvuln(health, gameTime); // a fresh 1.5 s window so nothing hurts right after coming back
    }
    hud.setHearts(health.hearts);
  }

  // Called by enemies (T08). Returns "hurt" | "ignored" | "depleted".
  function damagePlayer() {
    if (state !== "playing" || !stage) return "ignored";
    if (bossEnd > 0) return "ignored"; // T71: the bear is celebrating
    if (wolfRun && wolfRun.end > 0) return "ignored"; // T128: the trial is won
    if (puppRun && (puppRun.end > 0 || puppRun.lost || puppRun.escape)) return "ignored"; // T163: the show is won / the restart fade runs (T166: the escape plays)
    const result = hazardHit(health, gameTime, devOpts.invincible); // T66 dev: Can't get hurt; T131: every hazard goes through this one rule
    if (result === "hurt") hurtTime = 0.4;
    if (result === "hurt" || result === "depleted") sfx.hurt();
    applyHealthResult(result);
    return result;
  }
  window.skaGame = { damagePlayer };
  // ?stats only (T49 perf checks in headless Chrome): read Mikoy's feet / the rail and move her along it.
  if (new URLSearchParams(location.search).has("stats")) {
    window.skaGame.debug = {
      pos: () => ({ ...pos }),
      state: () => state,
      boss: () => boss,
      bossDone: () => bossDone, // T76
      audio: () => ({ boss: bossMusic.info(), stage: music.info() }), // T78
      arenaOn: () => ({ bear: !!(bearActor && bearActor.root.isEnabled()), stakes: scene.meshes.filter((m) => m.name === "stake" && m.isEnabled()).length, rocks: scene.meshes.filter((m) => m.name.startsWith("arena-rock-") && m.isEnabled()).length, discs: scene.meshes.filter((m) => m.name.startsWith("arena-zone-") && m.isEnabled()).length }),
      rail: () => (stage ? stage.rail : null),
      gems: () => (stage && gems ? { found: gems.found(), total: gems.total(), got: [...gemsGot].sort((a, b) => a - b), defs: stage.gemDefs, checkpoints: stage.checkpoints.map((c) => ({ x: c.x, y: c.y, z: c.z })) } : null), // T80
      goal: () => (stage ? stage.goal : null),
      residents: () => (villagers && villagers.stats ? { ...villagers.stats(), tris: villagers.tris, draws: villagers.draws, list: villagers.list.map((v) => ({ id: v.id, type: v.type, tier: v.tier, script: v.script, x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: v.speed, state: v.state, visible: v.visible, stand: v.stand })) } : null), // T151: the hub residents
      villagers: () => (villagers ? villagers.list.map((v) => ({ id: v.id, x: v.x, z: v.z, yaw: v.yaw, speed: v.speed, state: v.state, key: v.isKeyStoryNpc, next: v.patrol.next, pause: +v.patrol.pause.toFixed(2), yielding: v.patrol.yielding })) : null), // T96
      talkIndex: () => talkIdx,
      setGameTime: (t, hold = false) => { gameTime = t; clockHold = !!hold; }, // T120 shots: jump the game clock (the snowball cycle follows it); hold = it stands still
      snowballs: () => (snowRun ? { t: +gameTime.toFixed(2), balls: snowRun.balls.map((b) => ({ id: b.id, phase: b.phase, key: b.key, x: +b.x.toFixed(2), y: +b.cy.toFixed(2), z: +b.z.toFixed(2), alive: b.alive, shown: b.shown, popKey: b.popKey, def: b.def, meshOn: snowView ? snowView.meshes[b.index].isEnabled() : false })), tris: snowView ? snowView.tris : 0, laneLevels: snowView ? snowView.laneLevels() : [], laneOn: snowView ? snowView.lanes.map((m) => m.isEnabled()) : [] } : null), // T116 (T120: the red lanes' levels)
      signs: () => (signList ? { list: signList, open: signTalk, meshOn: signView ? signView.meshes[0].isEnabled() : false, tris: signView ? signView.tris : 0 } : null), // T116
      sfx: () => sfx, // T105: wrap sfx.miss to log the horn
      questMarks: () => [...document.querySelectorAll('.questmark')].filter((m) => m.style.display !== 'none').map((m) => ({ x: parseInt(m.style.left), y: parseInt(m.style.top) })),
      fish: () => ({ on: fishOn, spot: fishSpot, t: fishRun ? fishRun.t : 0, meter: fishRun ? fishRun.meter : 0, caught: fishRun ? fishRun.caught : false, fish: getVillageQuests(progress).quests.fish, keep: fishMeterKeep, arrows: fishRun ? fishRun.arrows.map((a) => ({ id: a.id, dir: a.dir, state: a.state, delta: +(a.tHit - fishRun.t).toFixed(3) })) : [] }), // T102
      wood: () => (woodRun ? { trees: woodRun.trees.map((t) => ({ id: t.id, x: t.x, z: t.z, hp: t.hp, state: t.state })), bundles: woodRun.bundles.map((b) => ({ x: b.x, z: b.z, state: b.state })), meshes: woodView ? woodView.meshes.map((m) => ({ name: m.name, on: m.isEnabled(), tris: m.getTotalIndices() / 3 })) : [] } : null), // T101
      woodTreeBars: () => [...document.querySelectorAll('.treebar')].filter((b) => b.style.display !== 'none').map((b) => b.querySelector('.treefill').style.width),
      interactShown: () => gateUiOn,
      seals: () => (sealRun ? { lit: sealRun.list.map((q) => q.lit), phase: sealRun.phase, open: +sealRun.open.toFixed(3), doors: archDoors.map((d) => ({ open: d.open })) } : null), // T139
      lightSeals: (which = null) => { if (sealRun) { for (const q of sealRun.list) if (!which || which.includes(q.i)) q.lit = true; applySealWorld(); } }, // T139 shots: every seal lit (the gate then opens as in play); T139b: or just these ([i, ...])
      zoneCam: () => (zoneCam ? { zone: zoneCam.zone && zoneCam.zone.id, k: +zoneCam.k.toFixed(3), w: +zoneCam.w.toFixed(3), yaw: +zoneYaw.yaw.toFixed(1) } : null), // T139b
      zoneCamYaw: (deg) => { zoneYaw = { yaw: deg, target: deg }; }, // T139b shots: turn the zone camera (as a hand turn would)
      sled: () => (sledRide ? { phase: sledRide.phase, s: +sledRide.s.toFixed(2), v: +sledRide.v.toFixed(2), lat: +sledRide.lat.toFixed(2), h: +sledRide.h.toFixed(2), bumps: sledRide.bumps, bumpT: +sledRide.bumpT.toFixed(2), time: +sledRide.time.toFixed(2), hearts: health.hearts, air: !!sledRide.air, onRamp: !!sledRide.onRamp, fall: !!sledRide.fall, camF: +sledRide.camF.toFixed(2), pitfalls: sledRide.pitfalls, jumps: sledRide.jumps, def: sledRide.def, hit: sledRide.obstacles.filter((o) => o.hit).length, kind: gateUiKind } : null), // T111
      wind: () => (windZones ? { ...windInfo, zones: windZones, t: gameTime, streaks: windStreaks ? windStreaks.mesh.isEnabled() : false } : null), // T112
      crystals: () => (crystalRun ? crystalRun.puzzles.map((p) => ({ id: p.id, kind: p.kind, solved: p.solved, progress: p.progress, n: p.n, order: p.order, showT: +p.showT.toFixed(2), wrongT: +p.wrongT.toFixed(2), near: p.near, solvedT: p.solvedT, lit: p.crystals.map((c) => c.lit), pos: p.crystals.map((c) => ({ x: c.x, y: c.y, z: c.z })), def: p.def, meshOn: crystalView ? crystalView.meshes.map((m) => m.isEnabled()) : [] })) : null), // T113
      icicles: () => (icicleRun ? icicleRun.icicles.map((q) => ({ id: q.id, row: q.row ?? q.def.row, state: q.state, t: +q.t.toFixed(2), early: q.early, x: q.x, y: q.y, z: q.z, ceilY: q.ceilY, len: q.len })) : null), // T114
      cave: () => (caveState ? { f: caveState.f, span: caveState.span } : null), // T114
      facePoint: (x, z) => { yaw = Math.atan2(x - pos.x, z - pos.z); player.rotation.y = yaw; }, // T113: turn her to a point (aim at a crystal)
      sledStart: () => (sledRide ? startRide(sledRide) : false),
      sledTo: (s) => { if (sledRide && sledRide.phase === "riding") sledRide.s = s; },
      teleport: (x, y, z) => { if (stage) { respawnAt({ x, y, z }); faceAlongRail(); } },
      puppDemo: () => puppDemo, // T162: { PB, fight, arena, bot, act, freeze, still, speed, drive, events, results } (?puppdemo)
      wolfDemo: () => wolfDemo, // T127: { layout, fight, arena, bot, freeze, drive } (?wolfdemo)
      wolf: () => wolfRun, // T128: the real trial ({ fight, arena, layout, done, end, cam, lock, ... })
      pupp: () => puppRun, // T163: the real Magic Show ({ PB, fight, arena, done, end, cam, lock, ... })
      puppInfo: () => (puppRun ? { phase: puppRun.fight.phase, act: puppRun.fight.act, round: puppRun.fight.round, step: puppRun.fight.step, done: puppRun.done, end: +puppRun.end.toFixed(2), starting: puppRun.starting, lost: puppRun.lost, storyDone: puppRun.storyDone, hearts: health.hearts, fighting: puppFighting(), cam: puppRun.cam ? { ...puppRun.cam } : null, camYaw: Math.atan2(camLook.x - cam.position.x, camLook.z - cam.position.z), fov: +(cam.fov * 180 / Math.PI).toFixed(1), lock: puppRun.lock ? { kind: puppRun.lock.kind, i: puppRun.lock.i, p: puppRun.lock.p, string: puppRun.lock.string } : null, bar: +puppRun.PB.puppBar(puppRun.fight).toFixed(3), clue: puppRun.clue, introOpen: puppRun.PB.puppIntroOpen(puppRun.fight), zones: puppRun.fight.zones.map((z) => ({ ...z })), hand: puppRun.fight.hand ? { ...puppRun.fight.hand } : null, arena: puppRun.arena.info(), castleDone: getCastleFlag(progress, "castleDone"), castleArrived: getCastleFlag(progress, "castleArrived"), castleHome: getCastleFlag(progress, "castleHome"), riverClean: getDessertRiverClean(progress), ribbon: castleRun ? castleRun.look.ribbon() : null, talking: castleRun ? castleRun.talking : false, bossMusic: castleMusic.info(), stageMusic: music.info(), checkpoint, busy, escape: puppRun.escape ? { part: puppRun.escape.part, t: +puppRun.escape.t.toFixed(3), total: +puppRun.escape.total.toFixed(3), skip: puppRun.escape.skip } : null, replayMark: castleRun ? castleRun.look.replayMark() : null, talkIdx } : null), // (T166: + escape, replayMark)
      wolfInfo: () => (wolfRun ? { phase: wolfRun.fight.phase, round: wolfRun.fight.round, state: wolfRun.fight.wolf.state, done: wolfRun.done, end: wolfRun.end, starting: wolfRun.starting, hearts: health.hearts, cam: wolfRun.cam ? { ...wolfRun.cam } : null, camYaw: Math.atan2(camLook.x - cam.position.x, camLook.z - cam.position.z), lock: wolfRun.lock ? wolfRun.lock.wolf : null, lamps: wolfRun.fight.lamps.map((l) => (l.lit ? 1 : 0)).join(""), melt: wolfRun.fight.melt, bar: wolfRun.WB.wolfBar(wolfRun.fight), bossMusic: wolfMusic.info(), stageMusic: music.info(), busy } : null),
      setBotInput: (fn) => { botInput = fn || null; }, // T128 drives: fn(input) -> input (the stick / buttons of a bot, through the real game)
      camera: () => ({ x: cam.position.x, y: cam.position.y, z: cam.position.z, lx: camLook.x, ly: camLook.y, lz: camLook.z }),
      scene: () => scene, // bird's-eye map shots
      outfit: () => mikoy.outfit(), // T123
      setOutfit: (o) => mikoy.setOutfit(o), // T123 shots: swap in play (compile check)
      hub: () => (hubRun ? { ride: hubRun.ride ? { ...hubRun.ride } : null, lift: { phase: hubRun.lift.phase, k: hubRun.lift.k, y: liftHeight(hubRun.lift), rider: hubRun.lift.rider, armed: hubRun.lift.armed }, spawns: stage.spawns, drumT: hubRun.drumT, hold: hubRun.hold } : null), // T133
      hubRide: (kind) => (hubRun ? startHubRide(kind) : false), // T133 shots: start the bounce (she must stand on the drum) or the slide
      // T157: the take-off (shots / tests): its state (the ride's clock and phase, the balloon's pose, the event log kept across the zone load), the
      // confirm open or not; takeoff(true) = start it as "Ya, terbang!" would (she must be at the balloon, story step 5)
      takeoff: (start = false) => {
        if (start) return startTakeoff();
        const R = hubRun && hubRun.ride && hubRun.ride.kind === "takeoff" ? hubRun.ride : null;
        return { on: !!R, asking: balloonAsk, t: R ? +R.t.toFixed(3) : null, phase: R ? takeoffAt(R.t).phase : null, pose: R ? takeoffAt(R.t) : null, balloon: stage && stage.look && stage.look.balloonTakeoffInfo ? stage.look.balloonTakeoffInfo() : null, log: takeoffLog.slice(), stickOnly: takeoffHud };
      },
      hubHold: (on) => { if (hubRun) hubRun.hold = !!on; }, // T133 shots: a ride (and a riding lift) stands still mid-way
      riverClean: (on) => { if (on !== undefined) applyRiverClean(setDessertRiverClean(progress, on === true)); return { saved: getDessertRiverClean(progress), mist: stage && stage.look && stage.look.mistInfo ? stage.look.mistInfo() : null }; }, // T145: the hub river (shots / tests)
      camYaw: (deg) => { areaYaw = { yaw: deg, target: deg }; }, // T133 shots: turn the area / hub camera (0 = looking north, 90 = east)
      // T156: the balloon sky zone (shots / tests): its state, the auto-pilot (the T155 bot's stick through the real game), a jump to a course
      // point (s, u, v), hold (the flight stands still: obstacles run on the course clock, so everything stands still)
      flight: () => (flight ? { phase: flight.phase, fphase: flight.f.phase, s: +flight.f.s.toFixed(2), u: +flight.f.u.toFixed(2), v: +flight.f.v.toFixed(2), cp: flight.f.cp, hearts: flight.f.health.hearts, bumps: flight.f.bumps, lost: flight.f.lost, found: flight.f.gems.found, total: flight.f.gems.defs.length, time: +flight.f.time.toFixed(2), repeats: flight.repeats, auto: !!flight.auto, hold: !!flight.hold, look: flight.look.info(), skyDone: getSkyDone(progress), countdown: skyCount.shown(), checkpoint: loadCheckpoint(progress), stickOnly: (document.getElementById("btn-jump") || {}).style?.display === "none", hints: flight.lastHints || [], guide: flight.lastGuide || null, camera: { x: cam.position.x, y: cam.position.y, z: cam.position.z, fov: cam.fov } } : null),
      flightAuto: (on) => { if (flight) flight.auto = on ? { dt: 1 / 60 } : null; },
      flightPlace: (sv, u = 0, v = 0) => { if (flight) { const f = flight.f; f.s = sv; f.u = u; f.v = v; f.vu = f.vv = f.pu = f.pv = 0; flight.cam = null; } },
      flightHold: (on) => { if (flight) flight.hold = !!on; },
      // T161: the castle (shots / tests): its state; castleDoor(open) = the dev buttons; castleSeq(start | t) starts the key sequence (she must
      // stand at the door) or holds it at t s (null: runs on); castleClean(on) = the cauldron's look; castleMarks(spec) = the test red zone /
      // round shadow on the stage floor ({ zone: { x, z, r }, dark: { x, z, r } } or null)
      castle: () => (castleRun ? { ...castleRun.look.info(), open: castleRun.open, saved: getCastleDoor(progress), seq: castleRun.seq ? { t: +castleRun.seq.t.toFixed(3), hold: castleRun.seq.hold } : null, asking: castleRun.asking, near: nearCastleDoor(castleRun.L, pos), stickOnly: castleRun.hud, zone: zoneCam && zoneCam.zone ? zoneCam.zone.id : null } : null),
      castleDoor: (open) => devCastleDoor(open === true),
      castleSeq: (arg) => { if (!castleRun) return false; if (arg === "start") return startCastleDoor(); if (castleRun.seq) { if (typeof arg === "number") { castleRun.seq.t = arg; castleRun.seq.hold = true; } else castleRun.seq.hold = false; } return !!castleRun.seq; },
      castleClean: (on) => { if (castleRun) castleRun.look.setClean(on === true); return castleRun ? castleRun.look.clean() : null; },
      castleMarks: (spec) => (castleRun ? castleRun.look.setTestMarks(spec || null) : false),
      dessert: () => ({ keys: getDessertKeys(progress), done: getDessertDone(progress), glowing: stage && stage.look && stage.look.glowing ? stage.look.glowing() : null, glowTris: stage && stage.look ? stage.look.glowTris || 0 : 0, introSeen: dessertIntroSeen(progress), story: getDessertStory(progress), storyNpc: dessertStoryNpc(getDessertStory(progress), getDessertDone(progress)), marks: marksShown, balloon: stage && stage.look && stage.look.balloonInfo ? { ...stage.look.balloonInfo(), colliders: !!stage.balloonOn, pieces: stage.hub && stage.hub.balloon ? stage.hub.balloon.pieces.length : 0 } : null, checkpoint: loadCheckpoint(progress), stage: stage ? stage.id : null, key: stage && stage.key ? { n: stage.key.n, spot: stage.key.spot, got: keyGot } : null, returnTo: stage ? stage.returnTo || null : null, banner: bannerEl ? bannerEl.textContent : "", bannerOn: !!(bannerEl && bannerEl.style.opacity === "1"), busy, gates: stage && stage.hub ? stage.hub.gates.map((g) => ({ id: g.id, x: g.x, y: g.y, z: g.z, yaw: g.goal.yaw })) : null }), // T135
    };
  }

  // Blob shadow under Mikoy. T44: it fades out where the near real-time shadow is on (Graphics High and the ground
  // under her receives it), and fades back in on Low or on ground that does not receive (e.g. moving platforms).
  let blobAlpha = config.world.shadowAlpha;
  function updateShadow(dt) {
    const hitInfo = scene.pickWithRay(new Ray(player.position, Vector3.Down(), 30), solid);
    if (!hitInfo.hit) { shadow.setEnabled(false); return; }
    const want = nearShadows.enabled() && hitInfo.pickedMesh && hitInfo.pickedMesh.receiveShadows ? 0 : config.world.shadowAlpha;
    blobAlpha += (want - blobAlpha) * Math.min(1, dt * 6);
    if (Math.abs(want - blobAlpha) < 0.005) blobAlpha = want;
    shadowMat.alpha = blobAlpha;
    if (blobAlpha <= 0) { shadow.setEnabled(false); return; }
    shadow.setEnabled(true);
    const h = Math.max(0, player.position.y - half - hitInfo.pickedPoint.y);
    shadow.position.set(player.position.x, hitInfo.pickedPoint.y + 0.03, player.position.z);
    const s = Math.max(0.4, 1 - h * 0.15);
    shadow.scaling.set(s, s, s);
  }

  function angleDiff(a, b) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // T131: on the summit lake (outside the fight: the fight has its own camera) the follow camera stays straight behind her (logic/camera.js lakeLateralFollow)
  const lakeCameraSpec = (pp) => { const lf = wolfRun ? lakeLateralFollow(config.camera.lateralFollow, pp, wolfRun.lake) : config.camera.lateralFollow; return lf === config.camera.lateralFollow ? config.camera : { ...config.camera, lateralFollow: lf }; };
  const caveCameraSpec = (spec) => (caveState && caveState.f > 0 ? { ...spec, lookHeight: spec.lookHeight + 1.7 * caveState.f, height: spec.height + 0.35 * caveState.f } : spec);
  function updateCamera(dt) {
    const pp = player.position;
    if (takingOff()) { takeoffCamera(); return; } // T157: the hub camera pulls back and tilts up after the rising balloon
    if (stage.kind === "area" || stage.kind === "hub") { // T81: the fixed 3/4 camera (never turns; the see-through shader clears buildings in the way)
      const aspec = { ...AREA_CAMERA, ...(stage.kind === "hub" ? HUB_CAMERA : {}), ...(stage.camera || {}) }; // T133: the hub preset
      areaYaw = stepAreaYaw(areaYaw, camTurnIn, dt, aspec.turnDamping);
      camTurnIn = 0;
      const t = areaCameraTarget({ x: pp.x, y: pp.y - half, z: pp.z }, snapCamera ? null : areaFocus, { ...aspec, yaw: areaYaw.yaw }, dt);
      areaFocus = t.focus;
      snapCamera = false;
      cam.position.set(t.position.x, t.position.y, t.position.z);
      camLook.set(t.lookAt.x, t.lookAt.y, t.lookAt.z);
      cam.setTarget(camLook);
      Object.assign(SEE_THROUGH, { cx: cam.position.x, cy: cam.position.y, cz: cam.position.z, mx: pp.x, my: pp.y + 0.4, mz: pp.z, feetY: pp.y - half });
      return;
    }
    if (wolfRun && wolfCamOn()) { updateWolfCamera(dt); return; } // T128: the fight camera turns round the lake by itself
    if (puppRun && puppRun.escape) { updateEscapeCamera(); return; } // T166: the escape scene's camera (the timeline's view)
    if (puppRun && puppFighting()) { updatePuppCamera(dt); return; } // T163: the Magic Show camera (turns by itself, stays on the audience side)
    if (puppRun && Math.abs(cam.fov - puppRun.baseFov) > 1e-4) cam.fov += (puppRun.baseFov - cam.fov) * Math.min(1, dt * 4); // (its narrower view eases back)
    const riding = !!sledRide && sledRide.phase === "riding"; // T117: while it sinks into a pit the camera follows it down a little. T111: the sled camera: behind and above the sled, the next curve visible
    const t = cameraTarget(stage.rail, { x: pp.x, y: riding ? (sledRide.fall ? ridePose(sledRide).gy + ridePose(sledRide).h * 0.45 : ridePose(sledRide).gy) : pp.y - half, z: pp.z }, riding ? sledCameraSpec(config.camera, sledRide.camF) : climbCam ? caveCameraSpec(climbCameraSpec(stage.rail, pp, lakeCameraSpec(pp))) : lakeCameraSpec(pp)); // T110: the climb look-up (T114: and a higher look inside the cave, so the hanging icicles are in view)
    let desired = new Vector3(t.position.x, t.position.y, t.position.z);
    let look = new Vector3(t.lookAt.x, t.lookAt.y, t.lookAt.z);

    // Wall collision: ray from the player's head to the wanted camera spot.
    const head = new Vector3(pp.x, pp.y + 0.4, pp.z);
    const to = desired.subtract(head);
    const dist = to.length();
    if (dist > 1e-4) {
      const dir = to.scale(1 / dist);
      const rayHit = scene.pickWithRay(new Ray(head, dir, dist), solid);
      if (rayHit.hit) {
        const d = Math.max(config.camera.minDistance, rayHit.distance - config.camera.wallMargin);
        desired = head.add(dir.scale(Math.min(d, dist)));
      }
    }
    // T139b: a camera zone (Spoke 4's open courtyard): the area-style follow camera (turnable) takes over inside it, blended over
    // ZONE_CAMERA.blend s both ways (logic/camera.js); it looks over the walls (the see-through shader clears them), no wall ray
    if (camZones) {
      const feet = { x: pp.x, y: pp.y - half, z: pp.z }, was = zoneCam;
      zoneCam = stepCameraZone(zoneCam, camZones, feet, dt, { snap: snapCamera });
      if (zoneCam.entered || (zoneCam.zone && !(was && was.zone))) { const v = zoneCam.zone.view || 0; zoneYaw = { yaw: v, target: v }; zoneFocus = null; } // (a fresh zone: its own heading, the focus on her)
      if (zoneCam.zone && zoneCam.w > 0) {
        zoneYaw = stepAreaYaw(zoneYaw, camTurnIn, dt, AREA_CAMERA.turnDamping);
        const a = areaCameraTarget(feet, zoneFocus, zoneCameraSpec(zoneCam.zone, zoneYaw.yaw), dt);
        zoneFocus = a.focus;
        const b = blendCameraTargets({ position: desired, lookAt: look }, a, zoneCam.w);
        desired = new Vector3(b.position.x, b.position.y, b.position.z);
        look = new Vector3(b.lookAt.x, b.lookAt.y, b.lookAt.z);
      } else zoneFocus = null;
      camTurnIn = 0;
    }

    if (snapCamera) {
      cam.position.copyFrom(desired);
      camLook.copyFrom(look);
      snapCamera = false;
    } else {
      const k = 1 - Math.exp(-config.camera.smoothing * dt);
      cam.position = Vector3.Lerp(cam.position, desired, k);
      camLook = Vector3.Lerp(camLook, look, k);
    }
    cam.setTarget(camLook);
    // T47: tell the see-through shader where the camera and Mikoy's head are.
    Object.assign(SEE_THROUGH, { cx: cam.position.x, cy: cam.position.y, cz: cam.position.z, mx: head.x, my: head.y, mz: head.z, feetY: pp.y - half });
  }

  // T128: the Ice Wolf fight camera (logic/camera.js stepWolfCamera): higher and wider, behind Mikha, turning by itself so the wolf (and, T130, in the
  // lamp rounds the lamp she aims at, else the nearest unlit one) stays in view; hand turning (drag right half, Q / R, pad) adds an offset that eases back. Starts from the rail
  // camera's heading (no snap) and follows with the rail camera's smoothing.
  function updateWolfCamera(dt) {
    const W = wolfRun, b = W.fight, pp = player.position, feet = { x: pp.x, y: pp.y - half, z: pp.z };
    const sdt = Math.max(dt, Math.min(0.25, frameDt)); // the turn and the hand-turn pause run on the real frame time (updateCamera gets it cut to 0.05 s)
    if (!W.cam) W.cam = wolfCameraInit(Math.atan2(camLook.x - cam.position.x, camLook.z - cam.position.z));
    const interest = [{ x: b.wolf.x, z: b.wolf.z, w: 1 }];
    if (b.phase === "lamps") { // T130: aim between the wolf and the lamp she is after
      let lamp = W.lock && W.lock.wolf === "lamp" ? W.lock : null;
      if (!lamp) { let bd = Infinity; for (const l of b.lamps) { if (l.lit) continue; const d = Math.hypot(l.x - pp.x, l.z - pp.z); if (d < bd) { bd = d; lamp = l; } } }
      if (lamp) interest.push({ x: lamp.x, z: lamp.z, w: 0.8 });
    }
    const r = stepWolfCamera(W.cam, { player: feet, interest, turn: (camTurnIn * Math.PI) / 180 }, sdt);
    camTurnIn = 0;
    W.cam = r.state;
    if (snapCamera) { cam.position.set(r.position.x, r.position.y, r.position.z); camLook.set(r.lookAt.x, r.lookAt.y, r.lookAt.z); snapCamera = false; }
    else {
      const k = 1 - Math.exp(-config.camera.smoothing * dt);
      cam.position.set(cam.position.x + (r.position.x - cam.position.x) * k, cam.position.y + (r.position.y - cam.position.y) * k, cam.position.z + (r.position.z - cam.position.z) * k);
      camLook.set(camLook.x + (r.lookAt.x - camLook.x) * k, camLook.y + (r.lookAt.y - camLook.y) * k, camLook.z + (r.lookAt.z - camLook.z) * k);
    }
    cam.setTarget(camLook);
    Object.assign(SEE_THROUGH, { cx: cam.position.x, cy: cam.position.y, cz: cam.position.z, mx: pp.x, my: pp.y + 0.4, mz: pp.z, feetY: pp.y - half });
  }
  // T128: the trial is running (or just won, before the end scenes): fight camera, seal, keep-in, hits
  function wolfFighting() {
    if (!wolfRun || wolfRun.done) return false;
    const ph = wolfRun.fight.phase;
    return ph === "matador" || ph === "lamps" || ph === "pause" || ph === "defeated";
  }
  const wolfCamOn = () => wolfFighting();
  // T128: the shot target in front of her: the crystal while the wolf is dizzy, else (T130, lamp rounds) the unlit lamp she faces most closely within
  // WOLF.lampReach (she walks to each lamp), else the wolf's body (a shot bounces off). Wider than the normal aim (the lake is 36 m across).
  const WOLF_AIM = { range: 24, cos: Math.cos(Math.PI / 4) };
  function pickWolfTarget(feet, facing) {
    const b = wolfRun.fight, fx = Math.sin(facing), fz = Math.cos(facing);
    let best = null, bestCos = WOLF_AIM.cos;
    const consider = (t, range = WOLF_AIM.range) => {
      if (!t || !t.alive) return;
      const dx = t.x - feet.x, dz = t.z - feet.z, d = Math.hypot(dx, dz);
      if (d > range) return;
      const c = d > 1e-6 ? (dx * fx + dz * fz) / d : 1;
      if (c >= bestCos) { bestCos = c; best = t; }
    };
    consider(b.crystalTarget);
    if (best) return best;
    for (const l of b.lamps) consider(l.target, wolfRun.WB.WOLF.lampReach);
    if (best) return best;
    consider(b.bodyTarget);
    return best;
  }

  // Magic shot, bolts, enemies and enemy contact. Runs once per rendered frame while playing.
  function updateCombat(dt) {
    const feet = { x: pos.x, y: pos.y, z: pos.z };
    // Shot targets: enemies and rolling logs.
    const base0 = () => (rollers.list.length ? enemies.list.concat(rollers.list) : enemies.list);
    const base1 = () => (woodRun ? base0().concat(woodRun.trees) : base0()); // T101: the quest trees are shot targets
    const base = () => (snowRun ? base1().concat(snowRun.targets) : base1()); // T116: a rolling snowball is a shot target (alive while it wobbles / rolls)
    const targets0 = () => (boss ? base().concat(boss.fenceTarget, boss.bearTarget) : base()); // T70: fence (fence phase) and bear (open phase)
    const targets1 = () => (crystalRun ? targets0().concat(crystalRun.all) : targets0()); // T113: the crystals (alive = not solved yet) are shot targets too
    const targets2 = () => (icicleRun ? targets1().concat(icicleRun.targets) : targets1()); // T114: the hanging cave icicles (alive = not dropped yet)
    const targets3 = () => (wolfRun && wolfFighting() ? targets2().concat(wolfRun.fight.targets) : targets2()); // T128: the wolf's body, crystal and (T130) the lamps
    const targets = () => (puppRun && puppFighting() ? targets3().concat(puppRun.fight.targets) : targets3()); // T163: the Magic Show's figures, balls, strings and her body
    // T113: a crystal in front of her wins over the nearest enemy: the one she faces most closely (the crystals stand in a row)
    const wolfLock = wolfRun && wolfFighting() ? pickWolfTarget(feet, yaw) : null; // T128
    if (wolfRun) wolfRun.lock = wolfLock;
    const puppLock = puppRun && puppFighting() ? pickPuppTarget(feet, yaw) : null; // T163
    if (puppRun) puppRun.lock = puppLock;
    const lockTarget = wolfLock || puppLock || (crystalRun && pickCrystal(feet, yaw, crystalRun)) || pickTarget(feet, yaw, targets0(), AIM) || (icicleRun && pickTarget(feet, yaw, icicleRun.targets, AIM)) || null; // the target the next shot would hit (T114: a hanging icicle when nothing else is in front)
    lockMarker.update(lockTarget, dt);
    const sledding = (!!sledRide && sledRide.phase === "riding") || takingOff(); // T111: on the sled: no shooting, enemies do not touch her (T132: bumps / pit falls hurt, see rideStep; T157: nor in the rising balloon)
    const shootPress = takeShootPress();
    if (!sledding && shootTick(shooter, gameTime, shootHeld, shootPress)) {
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const from = { x: pos.x + fx * 0.5, y: pos.y + half, z: pos.z + fz * 0.5 };
      const aim = lockTarget ? { x: lockTarget.x, y: lockTarget.y + 0.6, z: lockTarget.z } : null;
      bolts.fire(from, fx, fz, aim, lockTarget);
      shootTime = 0.3;
      sfx.shot();
    }
    if (gems) { gems.update(dt, feet); hud.setGems(gems.found(), gems.total()); }
    enemies.update(dt, feet);
    rollers.update(dt, feet);
    if (snowRun) { // T116: the climb's snowballs follow the game clock; a warning wobble = a soft rumble + small snow puffs (only when she is within earshot)
      for (const ev of stepSnowballs(snowRun, gameTime)) {
        if (ev.type !== "warn" || Math.hypot(ev.ball.x - feet.x, ev.ball.z - feet.z) > 45) continue;
        sfx.icicleShake(); sparkles.burst(ev.ball.x, ev.ball.cy - 0.2, ev.ball.z, 5);
        if (statLog) statLog(`[snowball] warn ${ev.ball.id} t=${gameTime.toFixed(2)}`);
      }
      snowView.update(snowRun, gameTime, feet, sledRide && sledRide.phase === "riding");
    }
    bolts.update(dt, targets(), (e) => {
      if (e.wolf) return wolfShot(e); // T128
      if (puppRun && puppRun.targets.has(e)) return puppShot(e); // T163
      if (e.boss) { // T70
        const br = damageBoss(boss, e);
        if (br === "broken") { sfx.roar(); if (statLog) statLog("[sfx] roar (fence broken)"); } // T78: the fence breaks, the bear sits dizzy
        if (br === "hit") sfx.hit();
        else if (br !== "ignored") { sfx.poof(); sparkles.burst(e.x, e.y + (e.boss === "fence" ? 1 : 1.5), e.z, 14); }
        if (br === "defeated" && bossEnd <= 0) bossEnd = 1.2; // T71
        return br;
      }
      if (e.snowball) { // T116: a magic shot bursts the snowball into a white poof; the next one comes on the normal cycle
        const sr = hitSnowball(e);
        if (sr === "defeated") { sfx.poof(); sparkles.burst(e.x, e.cy, e.z, 16); }
        return sr;
      }
      if (e.icicle) { // T114: a magic shot knocks a hanging icicle down early (T131: it hurts like a normal one if it lands on her)
        const kr = knockIcicle(e.ic);
        if (kr === "knocked") sfx.hit();
        return kr;
      }
      if (e.crystal) { // T113: a crystal puzzle: right = steady light + its chime, wrong = all dim (no penalty), the last right one = the happy chord
        const cr = hitCrystal(crystalRun.puzzles[e.puzzle], e.id);
        if (cr === "right") sfx.crystal(e.color); else if (cr === "wrong") sfx.crystalWrong(); else if (cr === "solved") sfx.crystalDone();
        return cr;
      }
      if (e.tree) { // T101: a quest tree: shake + chips, falls at 0 HP and drops a bundle
        const wr = hitTree(woodRun, e);
        // the bolt's own star burst (instanced, no extra draw call) is the chip sparkle: pooled sparkle spheres cost a draw call each
        if (wr === "hit") sfx.hit();
        else if (wr === "felled") { sfx.poof(); rebuildWorld(); }
        return wr;
      }
      const r = e.roller ? rollers.damage(e) : enemies.damage(e, 1);
      if (r === "defeated") sfx.poof(); else sfx.hit();
      return r;
    });
    sparkles.update(dt);
    if (boss) {
      for (const ev of updateBoss(boss, dt, feet, P.radius)) { // T70: rocks
        if (ev.type === "throw") { sfx.roar(); if (statLog) statLog("[sfx] roar (throw)"); continue; } // T78: the bear roars at the start of every throw
        if (ev.type !== "land") continue;
        sparkles.burst(ev.rock.to.x, boss.def.groundY + 0.3, ev.rock.to.z, 8);
        sfx.rockCrush(); if (statLog) statLog("[sfx] rockCrush"); // T78
        if (ev.hitPlayer) { damagePlayer(); if (state !== "playing") return; }
      }
      arena.update(boss, dt, feet); // T73: the bear turns to Mikoy while throwing
      if (bossEnd > 0) { bossEnd -= dt; if (bossEnd <= 0) { bossEnd = 0; endBossFight(); return; } } // T71 (T76: the end scenes, then back to play; the gate ends the stage)
    }
    if (wolfRun) { updateWolfFight(dt, feet); if (state !== "playing") return; } // T128
    if (puppRun) { updatePuppFight(dt, feet); if (state !== "playing") return; } // T163
    if (sledding) return; // T111: enemies and logs do not touch the sled
    if (snowRun && anySnowballTouches(snowRun, feet, P)) { // T116: a rolling snowball: -1 heart through the normal rule (invulnerable time, dev option, hearts running out)
      damagePlayer();
      if (state !== "playing") return;
    }
    // A rolling log touching Mikoy: -1 heart (ignored while invulnerable, see damagePlayer()).
    if (rollers.touching(feet, P)) {
      damagePlayer();
      if (state !== "playing") return;
    }
    for (const e of enemies.list) {
      if (!canHurt(e)) continue;
      if (Math.hypot(e.x - pos.x, e.z - pos.z) < (e.radius ?? ENEMY.radius) + P.radius && pos.y < e.y + (e.height ?? 1.2) && pos.y + P.height > e.y) {
        damagePlayer();
        if (state !== "playing") return;
      }
    }
  }

  // Picks Mikoy's animation state from the controller (ignored when ?pose= froze a pose).
  function animateMikoy(dt) {
    hurtTime = Math.max(0, hurtTime - dt);
    shootTime = Math.max(0, shootTime - dt);
    if (sledRide && sledRide.phase === "riding") { mikoy.setState("sit"); mikoy.update(dt, 0); return; } // T111
    if (hubRun && hubRun.ride) { mikoy.setState(hubRun.ride.kind === "takeoff" ? (hubRun.ride.air ? "jump" : "idle") : hubRun.ride.kind === "slide" ? "sit" : hubRun.ride.t < stage.hub.bounce.time * 0.72 ? "jump" : "fall"); mikoy.update(dt, 0); return; } // T133 (T157: the take-off: idle in the basket, a hop over the rim)
    const speed = Math.hypot(ctrl.vx, ctrl.vz);
    let anim;
    if (hurtTime > 0) anim = "hurt";
    else if (shootTime > 0) anim = "shoot";
    else if (ctrl.jumping || airTime > 0.08) anim = ctrl.vy > 0 ? "jump" : "fall";
    else if (speed > 0.3) anim = "run"; // no sprint any more: the run motion is the only way she moves
    else anim = "idle";
    mikoy.setState(anim);
    mikoy.update(dt, speed / P.sprintSpeed);
  }

  // T111: one fixed step on the sled. The ride logic moves the sled along the lane; Mikoy sits on it; a bump slows it (poof).
  // T132: a bump and a pit fall each cost 1 heart through damagePlayer() (the T131 hazardHit rule: blink, sound, dev "Can't get hurt").
  // The last heart lost on the sled = back at the checkpoint (respawnAt resets the ride): the rest of this step's events are dropped.
  function rideStep(inp, dt) {
    const events = stepRide(sledRide, { steer: inp.x, jumpPressed: inp.jumpPressed }, dt);
    const p = ridePose(sledRide);
    pos.x = p.x; pos.y = p.y; pos.z = p.z;
    ctrl.vx = ctrl.vy = ctrl.vz = 0; ctrl.jumping = false;
    airTime = 0; wasAir = 0; wasJumping = false;
    yaw = p.yaw;
    player.rotation.y = yaw;
    player.position.set(pos.x, pos.y + half, pos.z);
    sledView.place(p, dt);
    for (const e of events) {
      if (e.type === "hop") sfx.jump();
      else if (e.type === "land") { // T117: a ramp landing is soft: a little squash and a snow puff, no slowdown
        sfx.land();
        if (e.soft) { sledView.squash(); sfx.poof(); sparkles.burst(p.x, p.gy + 0.3, p.z, 12); if (statLog) statLog(`[sled] soft landing, ${e.pit ? "pit s=" + e.pit.s0 : ""} (hearts ${health.hearts})`); }
      } else if (e.type === "ramp") { if (statLog) statLog(`[sled] on the ramp at pit s=${e.pit.s0}`); }
      else if (e.type === "launch") { sfx.jump(); if (statLog) statLog(`[sled] launch over pit s=${e.pit.s0}, air ${e.T.toFixed(2)} s (hearts ${health.hearts})`); }
      else if (e.type === "pitfall") { // T117: missed the ramp: the sled drops into the pit behind a quick fade. T132: -1 heart
        sfx.poof();
        sparkles.burst(p.x, p.gy, p.z, 14);
        if (e.damage > 0 && damagePlayer() === "depleted") { if (statLog) statLog(`[sled] pitfall at pit s=${e.pit.s0}: last heart, back at the checkpoint`); return; }
        pitFade = true; // the sled sinks for a moment in view, then the screen fades (the fade is undone at the respawn below)
        setTimeout(() => { if (pitFade && sledRide && sledRide.fall) fader.fadeOut(400); }, 350);
        if (statLog) statLog(`[sled] pitfall at pit s=${e.pit.s0} (hearts ${health.hearts})`);
      } else if (e.type === "respawn") { // back on the lane before the ramp, riding slowly
        snapCamera = true;
        pitFade = false;
        fader.fadeIn(450);
        if (statLog) statLog(`[sled] back on the lane at s=${e.s.toFixed(1)} (hearts ${health.hearts})`);
      }
      else if (e.type === "bump") { // snow poof + soft sound, the obstacle is gone. T132: -1 heart
        sfx.poof();
        sparkles.burst(e.obstacle.x, e.obstacle.y + (e.obstacle.kind === "snowman" ? 1.0 : 0.3), e.obstacle.z, 14);
        sledView.hideObstacle(e.obstacle.id);
        if (e.damage > 0 && damagePlayer() === "depleted") { if (statLog) statLog(`[sled] bump ${e.obstacle.kind} #${e.obstacle.id}: last heart, back at the checkpoint`); return; }
        if (statLog) statLog(`[sled] bump ${e.obstacle.kind} #${e.obstacle.id} (hearts ${health.hearts})`);
      } else if (e.type === "end") { // stopped on the run-out: Mikoy hops off, the sled stays parked
        const d = dismountPoint(sledRide);
        sledView.park(p);
        pos.x = d.x; pos.y = d.y + 0.05; pos.z = d.z;
        player.position.set(pos.x, pos.y + half, pos.z);
        yaw = d.yaw; player.rotation.y = yaw;
        resetSafeGround(safeGround);
        sparkles.burst(d.x, d.y + 0.6, d.z, 8);
        sfx.checkpoint();
        if (statLog) statLog("[sled] end: dismount");
      }
    }
  }

  // T133: start a hub ride (bounce: from where she stands on the drum; slide: from the canopy). Input is locked and collision is off until it ends.
  function startHubRide(kind) {
    if (!hubRun || hubRun.ride) return false;
    hubRun.ride = { kind, t: 0, start: kind === "bounce" ? bounceStart(stage.hub.bounce, pos) : null };
    hubRun.drumT = 0;
    ctrl.vx = ctrl.vy = ctrl.vz = 0; ctrl.jumping = false;
    gateUi(false);
    if (kind === "bounce") { hubRun.squashT = 0; sfx.jump(); sparkles.burst(stage.hub.drum.x, stage.hub.drum.top + 0.3, stage.hub.drum.z, 10); }
    else sfx.checkpoint();
    if (statLog) statLog(`[hub] ${kind} start`);
    return true;
  }
  // One fixed step of a bounce / slide: the pose comes from logic/hubRides.js; at the end she stands on the deck / on Tier 1.
  function hubRideStep(dt) {
    const R = hubRun.ride;
    if (R.kind === "takeoff") { takeoffStep(R, dt); return; } // T157
    if (!hubRun.hold) R.t += dt;
    const p = R.kind === "bounce" ? bounceArc(stage.hub.bounce, R.t, R.start) : slidePath(stage.hub.slide, R.t);
    pos.x = p.x; pos.y = p.y; pos.z = p.z;
    ctrl.vx = ctrl.vy = ctrl.vz = 0; ctrl.jumping = false;
    airTime = R.kind === "bounce" ? 1 : 0; wasAir = 0; wasJumping = false;
    yaw = p.yaw; player.rotation.y = yaw;
    player.position.set(pos.x, pos.y + half, pos.z);
    if (!p.done) return;
    hubRun.ride = null;
    pos.y += 0.02; player.position.y = pos.y + half;
    resetSafeGround(safeGround);
    sfx.land();
    if (R.kind === "slide") sparkles.burst(pos.x, pos.y + 0.4, pos.z, 10);
    if (statLog) statLog(`[hub] ${R.kind} end at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`);
  }
  // T133: the Syrup Spiral Slide's canopy on the Tier 2 rim: the interact button (the sled icon) starts the slide.
  function updateSlideTop() {
    const near = hubRun && !hubRun.ride && state === "playing" && !busy && stage.world.groundedAt(pos) && atSlideTop(stage.hub, pos);
    if (!near) return false;
    gateUi(true, null, "sled");
    if (takeInteractPress()) startHubRide("slide");
    return true;
  }

  function physicsStep(inp, dt) {
    if (state !== "playing") return;
    if (botInput) inp = botInput(inp); // T128: ?stats drives only (a bot's stick / buttons through the real game)
    if (talkIdx >= 0 || fishOn || balloonAsk) inp = { ...inp, x: 0, y: 0, jumpPressed: false, jumpHeld: false, shoot: false }; // T96: a villager's dialog is open: Mikoy stands still (T157: also the balloon's question)
    if (castleRun && (castleRun.seq || castleRun.asking)) inp = { ...inp, x: 0, y: 0, jumpPressed: false, jumpHeld: false, shoot: false }; // T161: the castle door's keys fly / the castle balloon asks: she stands still
    if (!clockHold) gameTime += dt;
    shootHeld = !!inp.shoot; // read by updateCombat() once per frame (the loop hands us the frame's input)
    if (sledRide && sledRide.phase === "riding") { rideStep(inp, dt); return; } // T111: the sled rides itself; the stick steers, jump hops
    if (hubRun) { // T133: the hub rides. The lift steps first (its cabin is the world's moving platform); a bounce / slide moves her by itself.
      const L = hubRun.lift, feetIn = stage.world.onMover(pos);
      const evs = stepLift(L, hubRun.hold && L.rider ? 0 : dt, { inCup: !hubRun.ride && feetIn, level: pos.y > L.def.split ? "top" : "bottom", blocked: liftBlocked(L, pos, inShaft(stage.hub, pos, P.radius), P.height) });
      for (const e of evs) {
        if (e.type === "start" && e.rider) { sfx.checkpoint(); sparkles.burst(L.def.x, liftHeight(L) + 2.4, L.def.z, 8); } // the bell dings
        else if (e.type === "arrive" && e.rider) { sfx.land(); resetSafeGround(safeGround); }
      }
      if (hubRun.ride) { shootHeld = false; hubRideStep(dt); return; }
      if (L.phase === "moving" && L.rider) { shootHeld = false; inp = { ...inp, x: 0, y: 0, jumpPressed: false, jumpHeld: false, shoot: false }; } // riding the cup: hands off
    }
    // Camera-relative movement: stick up = away from camera.
    let fx = camLook.x - cam.position.x, fz = camLook.z - cam.position.z;
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl; fz /= fl;
    const mx = fx * inp.y + fz * inp.x;
    const mz = fz * inp.y - fx * inp.x;

    // T136b: the soggy raft counts her time on it, wobbles (squelch), sinks and comes back up; platformAt reads its depth (def.sog.dy).
    for (const d of soggies) {
      const ev = stepSoggy(d.sog, d, dt, pos, platformAt(d, gameTime));
      if (ev === "wobble" || ev === "sink") { if (d.crumble) sfx.crumble(); else sfx.squelch(); } // (T139: a crumble tile crumbles)
    }
    for (const d of archDoors) d.open = sealRun ? gateOpenK(sealRun) : 0; // T139: the arch gate's doors slide as the seals say
    // Moving platforms slide to the current time and carry Mikoy when she rides one. (T133: the hub's one platform is the lift cabin: its own clock.)
    stage.world.update(hubRun ? liftMoverTime(hubRun.lift) : gameTime, pos);
    const grounded = stage.world.groundedAt(pos);
    airTime = grounded ? 0 : airTime + dt;
    let push = windZones ? windPush(windZones, pos, gameTime) : null;
    if (hubRun && grounded) { const sl = slideSlip(stage.hub.slide, pos, P.walkSpeed); if (sl) push = sl; } // T134d: the Syrup Spiral Slide is down-only: standing on it carries her back down
    if (wolfRun && wolfRun.knock.t > 0) { // T128: the knock-back after a wolf hit: a short push that fades out (her own control stays)
      const k = wolfRun.knock, f = k.t / WOLF_KNOCK.time;
      push = { x: (push ? push.x : 0) + k.x * f, z: (push ? push.z : 0) + k.z * f };
      k.t = Math.max(0, k.t - dt);
    }
    if (puppRun && puppRun.knock.t > 0) { // T163: the knock-back after a Magic Show hit (out of the red zone), fading out
      const k = puppRun.knock, f = k.t / PUPP_KNOCK.time;
      push = { x: (push ? push.x : 0) + k.x * f, z: (push ? push.z : 0) + k.z * f };
      k.t = Math.max(0, k.t - dt);
    }
    const out = step(ctrl, { moveX: mx, moveY: mz, jumpPressed: inp.jumpPressed, jumpHeld: inp.jumpHeld, sprint: false }, dt, grounded, grounded && iceMap && iceMap.count ? iceMap.at(pos) : null, push); // T109: ice under the feet; T112: the wind's push (null = none)
    stage.world.move(pos, out.vx, out.vy, out.vz, dt);
    if (villagers) pushOut(pos, P.radius, villagers.solid ? villagers.solid(pos.y) : villagers.list); // T96: the villagers are solid (a 0.32 m circle each); she is moved out, they never push her (T151: the hub residents on her floor + the baker's table)
    if (stage.clamp) stage.clamp(pos, P.radius); // T81: area stages: stay inside the village, the bridge and the landing
    if (drumDefs.length) { // T137: a spoke drum throws her up (her steering stays her own: the mid-air choice); a happy boing
      const d = padBounce(ctrl, drumDefs, pos, stage.world.groundedAt(pos), P.gravity);
      if (d) { if (drums) drums.boing(d, gameTime); sfx.jump(); sparkles.burst(d.x, d.y + d.h / 2 + 0.25, d.z, 6); wasAir = 0; }
    }
    if (sealRun) for (const e of stepSeals(sealRun, pos, stage.world.groundedAt(pos), dt)) { // T139: standing on a seal lights it; all 3 open the gate
      if (e.type === "lit") { const s = sealRun.list.find((q) => q.i === e.i); sfx.crystal(e.i); if (s) { sparkles.burst(s.x, s.top + 0.8, s.z, 18); sparkles.burst(s.x, s.top + 3.5, s.z, 14); } applySealWorld(); } // T139b: the column bursts into sparkles; the medallion sinks (its collision too)
      else if (e.type === "allLit") { sfx.crystalDone(); sfx.rockCrush(); }
      else if (e.type === "opened") { const d = archDoors[0]; sfx.rockCrush(); if (d) sparkles.burst(d.from.x, d.from.y - 1.5, d.from.z, 14); }
    }
    player.position.set(pos.x, pos.y + half, pos.z);
    if (hubRun && !busy) { // T133: the Jelly Bounce Drum: standing on it for BOUNCE.dwell s, or landing on it, launches her
      if (stage.world.groundedAt(pos) && onDrum(stage.hub, pos, P.radius)) {
        hubRun.drumT += dt;
        if (hubRun.drumT >= BOUNCE.dwell || airTime > 0.2) { startHubRide("bounce"); return; }
      } else hubRun.drumT = 0;
    }
    if (wolfRun && !wolfRun.done) { // T128: on the lake while the trial runs (the bank + the two seals hold her; this keeps her off the snow bank too)
      const L = wolfRun.lake;
      if (wolfFighting() || wolfRun.starting) {
        const dx = pos.x - L.x, dz = pos.z - L.z, d = Math.hypot(dx, dz), lim = L.r - P.radius;
        if (d > lim) { pos.x = L.x + (dx / d) * lim; pos.z = L.z + (dz / d) * lim; player.position.set(pos.x, pos.y + half, pos.z); }
      } else if (wolfRun.fight.phase === "idle" && !wolfRun.starting && !busy) { // crossing into the lake through the arrival opening starts it
        const T = wolfRun.layout.trigger;
        if ((pos.x - T.x) * T.dx + (pos.z - T.z) * T.dz >= 0 && Math.hypot(pos.x - L.x, pos.z - L.z) < L.r + 1 && Math.abs(pos.y - L.y) < 3) { beginWolfFight(); return; }
      }
    }
    if (puppRun && !puppRun.done) { // T163: on the round stage while the Magic Show runs (a soft keep-in ring); stepping onto it from the theatre starts it
      const S = puppRun.def.stage, dx = pos.x - S.x, dz = pos.z - S.z, d = Math.hypot(dx, dz);
      if (puppFighting() || puppRun.starting) {
        const lim = S.r - P.radius;
        if (d > lim) { pos.x = S.x + (dx / d) * lim; pos.z = S.z + (dz / d) * lim; player.position.set(pos.x, pos.y + half, pos.z); }
        if (puppRun.fight.phase === "act3" && pushOut(pos, P.radius, puppRun.fight.puppets.filter((pu) => !pu.freed).map((pu) => ({ x: pu.x, z: pu.z, r: PUPP_SOLID })))) player.position.set(pos.x, pos.y + half, pos.z); // the big puppets are solid
      } else if (puppRun.fight.phase === "idle" && !puppRun.starting && !puppRun.lost && !busy && d < S.r - 0.4 && pos.y > puppRun.def.groundY - 0.06 && stage.world.groundedAt(pos)) { beginPuppFight(); return; }
    }
    if (boss) { // T70: Mikoy stays on her side of the fence until the bear is defeated; the trigger line starts the fight
      if (keepBack(boss, pos, P.radius)) player.position.set(pos.x, pos.y + half, pos.z);
      if (boss.phase === "idle" && !bossStarting && (pos.x - bossTrigger.x) * bossTrigger.dx + (pos.z - bossTrigger.z) * bossTrigger.dz >= 0) {
        beginBossFight();
        return;
      }
    }

    // Jump and land sounds (a land is a touchdown after more than ~0.25 s in the air).
    if (ctrl.jumping && !wasJumping) sfx.jump();
    wasJumping = ctrl.jumping;
    if (!grounded) wasAir += dt;
    else { if (wasAir > 0.25 && out.vy <= 0) sfx.land(); wasAir = 0; }

    // Face the movement direction at turnSpeedDeg per second.
    if (Math.hypot(mx, mz) > 0.1) {
      const target = Math.atan2(mx, mz);
      const maxTurn = (P.turnSpeedDeg * Math.PI / 180) * dt;
      const d = angleDiff(yaw, target);
      yaw += Math.abs(d) <= maxTurn ? d : Math.sign(d) * maxTurn;
      player.rotation.y = yaw;
    }

    // Remember safe ground (grounded, >= 0.6 m from an edge, not on a moving platform).
    if (out.vy <= 0 && stage.world.groundedAt(pos) && !(windZones && onWindDeck(windZones, pos))) noteGrounded(safeGround, pos, stage.world.distanceToEdge(pos), stage.world.onMover(pos), gameTime); // T116: never a safe spot on a wind deck (she comes back to the landing)

    // Fall: -1 heart, back to the last safe ground (to the checkpoint with full hearts when hearts run out).
    // (T66 dev Can't get hurt: the fall still respawns at the safe ground, but no heart is lost.)
    // T115: on the snow stage the drawn ground (visual only) can lie far above killY: reset as soon as she sinks 1.5 m into it.
    if (player.position.y < stage.killY || (stage.groundAt && player.position.y < stage.groundAt(player.position.x, player.position.z) - 1.5)) applyHealthResult(devOpts.invincible || fallFree || stage.kind === "hub" ? "respawn" : fall(health, gameTime)); // T133: a fall in the hub costs no heart

    // Checkpoints: light and store
    const feetY = player.position.y - half;
    stage.checkpoints.forEach((c, i) => {
      if (Math.hypot(player.position.x - c.x, player.position.z - c.z) < c.radius && Math.abs(feetY - c.y) < 2) {
        if (checkpoint !== i) sfx.checkpoint();
        checkpoint = i; c.setLit(true);
        saveCheckpoint(progress, stage.id, i, [...gemsGot].sort((a, b) => a - b), stage.gemDefs.length); // T66/T80: Continue (no write when unchanged)
      }
    });

  }

  // T76: the stone gate. In front of it (grounded, playing; with a boss only after the end scenes) the touch button pops in and a
  // hint floats over the arch; E / Enter / pad Y / the button open it: sparkles, then the stage completes (finishStage).
  let gateUiKind = "gate"; // "gate" or "talk" (T99: the talk button / hint show a speech bubble)
  function gateUi(on, sp = null, kind = "gate") {
    if (on && sp) hud.setGateHint(sp.x, sp.y, kind); else if (gateUiOn) hud.hideGateHint();
    if (on !== gateUiOn || (on && kind !== gateUiKind)) setInteractButton(on, kind);
    gateUiOn = on;
    if (on) gateUiKind = kind;
  }
  // Returns true while she stands in front of a usable gate (the button / hint are then the gate's).
  function updateGate(dt) {
    const usable = state === "playing" && stage && stage.goal && gateTimer <= 0 && (!boss || bossDone) && bossEnd <= 0 && (!wolfRun || wolfRun.done) && !busy; // T128: after the Ice Wolf end scenes
    const near = usable && stage.world.groundedAt(pos) && nearGate(pos, stage.goal);
    if (!near) return false;
    gateUi(true, toScreen(gateOpening(stage.goal, 3.1))); // the hint floats in the arch opening
    if (takeInteractPress()) {
      const o = gateOpening(stage.goal, 1.7);
      sparkles.burst(o.x, o.y, o.z, 18);
      sparkles.burst(o.x, o.y + 1.2, o.z, 10);
      sfx.checkpoint();
      gateTimer = 0.8;
      gateUi(false);
    }
    return true;
  }

  // T111: the waiting sled. Next to it (grounded, playing) the touch button shows the sled icon (E / Enter / pad Y too); a press sits Mikoy
  // down and starts the ride. Returns true while the sled button is up. (No floating hint: the hint icons are the gate / bubble / rod.)
  function updateSledPad() {
    const near = sledRide && state === "playing" && !busy && stage.world.groundedAt(pos) && nearPad(sledRide, pos);
    if (!near) return false;
    gateUi(true, null, "sled");
    if (takeInteractPress()) {
      startRide(sledRide);
      sledView.setBarrier(false); // T117: the barrier lets the sled through (it is back when the sled is reset to its pad)
      gateUi(false);
      sfx.checkpoint();
      if (statLog) statLog("[sled] ride start");
    }
    return true;
  }

  // T96: Talk. Within 2.2 m of a villager (the gate wins when both are in reach) the same interact button / hint as the gate appears
  // (the hint floats over the nearest villager); a press stops that villager (it turns to face her, nods) and opens its dialog (the
  // story box over the live game, lines from public/story/village-<type>[-<n>].txt); closing it lets the villager walk on.
  let talkHintIdx = -1, marksShown = false; // T105: the villager showing the talk hint (no star over it); are quest stars on screen
  const HUB_MARK_FAR = 70; // T152: m, the Dessert Town story star's view distance (the whole hub)
  function updateTalk() {
    talkHintIdx = -1;
    if (talkIdx >= 0) return true; // a dialog is open: no button
    if (villagers && stage.kind === "hub" && (hubGateAt(stage.hub.gates, pos) || (signList && nearestSign(signList, pos)) || atSlideTop(stage.hub, pos))) return false; // T151: a hub gate, sign post or the slide wins over a resident close by
    const near = villagers && state === "playing" && !busy && stage.world.groundedAt(pos) ? villagers.nearest(pos) : null;
    if (!near) return false;
    talkHintIdx = near.index;
    gateUi(true, toScreen(villagers.headPoint(near.index)), "talk");
    if (takeInteractPress()) openTalk(near.index);
    return true;
  }
  // T116: a wooden sign post. Within SIGN.near of one (grounded, playing) the same interact button / speech-bubble hint as a villager shows; a press
  // opens the post's script (public/story/<script>.txt) in the gold dialog box over the live game, and she stands still while it is open.
  function updateSign() {
    if (!signList || signTalk || state !== "playing" || busy || talkIdx >= 0 || !stage.world.groundedAt(pos)) return signTalk;
    const near = nearestSign(signList, pos);
    if (!near) return false;
    gateUi(true, toScreen(signView.headPoint(near.index)), "talk");
    if (takeInteractPress()) openSign(near.sign);
    return true;
  }
  async function openSign(sign) {
    signTalk = true; talkIdx = 9000; // talkIdx >= 0 freezes Mikoy like a villager's dialog (no villagers in this stage)
    gateUi(false);
    takeShootPress();
    try {
      const script = await loadStory(sign.script, import.meta.env.BASE_URL);
      if (script && script.steps.some((st) => st.type === "say") && script.errors.length === 0) await story.talk(script);
      else if (script && script.errors.length) await story.talk(script);
    } catch (e) { console.error("[Super Koy] sign dialog failed", e); }
    signTalk = false; talkIdx = -1;
    takeInteractPress(); takeShootPress();
  }
  // T105: a small gold star over every villager with a quest waiting: the four givers from the elder's first talk until they have said
  // thanks, and the elder when all four are thanked (waiting for the last talk). Projected DOM markers (no 3D cost): hidden while the villager
  // shows the talk hint, during dialogs and minigames, behind the camera, or > 30 m away.
  function updateQuestMarks() {
    const pts = [];
    if (villagers && stage && (stage.kind === "area" || stage.kind === "hub") && state === "playing" && !busy && talkIdx < 0 && !fishOn && !memCur) {
      const want = []; // indices into villagers.list
      if (stage.kind === "area") {
        const q = getVillageQuests(progress);
        const givers = [];
        if (q.stage === "questsActive") for (const id of QUEST_IDS) { if (q.quests[id].state !== "thanked") givers.push(QUEST_DEFS[id].giver); }
        else if (q.stage === "allDone") givers.push(ELDER);
        for (const g of givers) want.push(villagers.list.findIndex((v) => v.type === g.type && v.copy === g.copy));
      } else { // T152: Dessert Town: one star over the resident whose talk plays the next story scene (baker / guard-3 / elder; none at step 4)
        const id = dessertStoryNpc(getDessertStory(progress), getDessertDone(progress)); // (T154: the elder again at step 4 once all 5 spokes are done)
        if (id) want.push(villagers.list.findIndex((v) => v.id === id));
      }
      const far = stage.kind === "hub" ? HUB_MARK_FAR : 30; // T152: the hub star shows from anywhere in town (it guides her up the tiers)
      for (const i of want) {
        if (i < 0 || i === talkHintIdx) continue;
        const v = villagers.list[i];
        if (stage.kind === "hub" ? Math.hypot(v.x - pos.x, v.y - pos.y, v.z - pos.z) > far : Math.hypot(v.x - pos.x, v.z - pos.z) > far) continue;
        const h = villagers.headPoint(i), sp = toScreen({ x: h.x, y: h.y + 0.55, z: h.z });
        if (sp) pts.push(sp);
      }
    }
    if (pts.length || marksShown) hud.setQuestMarks(pts);
    marksShown = pts.length > 0;
  }
  // T100: what the talk does depends on the quests (logic/quests.js routeTalk): the elder's first / last talks are key-art scenes (fade to
  // black -> scene -> back), the quest givers offer / report / thank, everybody else keeps the T96 / T97 lines.
  async function openTalk(i) {
    const v = villagers && villagers.list[i];
    if (!v) return;
    talkIdx = i;
    villagers.startTalk(i);
    gateUi(false);
    takeShootPress();
    const hubRoute = stage && stage.kind === "hub" ? thanksRoute(dessertTalkRoute(getDessertStory(progress), v.id, v.script, getDessertDone(progress)), v.script, getCastleFlag(progress, "castleDone")) : null; // T152: the story scene or the step's talk file (T163: + the thank-you talks once the castle is done)
    const route = stage && stage.kind === "area" ? routeTalk(getVillageQuests(progress), v.type, v.copy, v.script) : hubRoute ? { kind: hubRoute.kind === "scene" ? "dessert-scene" : "normal", script: hubRoute.script, after: null, next: hubRoute.next, fallback: hubRoute.fallback || null } : { kind: "normal", script: v.script, after: null };
    let scene = route.kind === "elder-first" || route.kind === "elder-done" || route.kind === "dessert-scene";
    let script = null;
    try { script = await loadStory(route.script || v.script, import.meta.env.BASE_URL); } catch (e) { script = null; }
    if (!script || (route.script !== v.script && !script.steps.length && !script.errors.length)) { // a missing quest script: the everyday lines
      if (route.kind === "dessert-scene") scene = false; // T152: no scene file: the resident's own lines, as a talk (no step change)
      if (route.fallback && route.fallback !== v.script) { try { script = await loadStory(route.fallback, import.meta.env.BASE_URL); } catch (e) { script = null; } } // T163: no -thanks file: the talk she would have had
      if (!script || (!route.fallback || route.fallback === v.script || (!script.steps.length && !script.errors.length))) { try { script = await loadStory(v.script, import.meta.env.BASE_URL); } catch (e) { script = null; } }
    }
    const hasLines = !!script && script.errors.length === 0 && script.steps.some((st) => st.type === "say");
    let applied = false; // T123: the elder's first talk applies its result under the black screen (the outfit swap is not seen)
    const storyNext = () => { if (route.kind === "dessert-scene" && stage && stage.kind === "hub") { setDessertStory(progress, route.next); applyBalloon(); } }; // T152: the next step (the star moves on) under the black screen (T154: the balloon appears there at step 5)
    if (scene && hasLines && !devOpts.skipStory) await playTalkScene(script, route.kind === "elder-first" && stage && stage.kind === "area" ? () => { applied = true; applyTalkResult(route.after, route.quest); } : route.kind === "dessert-scene" ? storyNext : null);
    else if (scene && hasLines) { storyNext(); /* dev Skip story: straight to the result */ }
    else if (hasLines && route.kind === "giver-progress" && route.quest === "cook") { try { await runCooking(); } catch (e) { console.error("[Super Koy] cooking failed", e); } } // T104
    else if (hasLines && route.kind === "giver-progress" && route.quest === "maths") { try { await runMathsQuiz(script.cast); } catch (e) { console.error("[Super Koy] quiz failed", e); } } // T103
    else if (hasLines) { try { await story.talk(script); } catch (e) { console.error("[Super Koy] dialog failed", e); } }
    else { if (script && script.errors.length) await story.talk(script); await new Promise((r) => setTimeout(r, 1200)); } // no (or a broken) script: only the greeting nod
    talkIdx = -1;
    takeInteractPress(); takeShootPress(); // taps made during the dialog are not for the world
    if (stage && stage.kind === "area" && !applied) applyTalkResult(route.after, route.quest);
  }
  // T103: the children's maths quiz. The question is the child's line in the gold dialog box with 3 answer buttons (tap / click, keys 1-3 or
  // arrows + Enter, pad d-pad + A / Y); "Selesai" / Esc / pad B stops. A right answer counts +1 (saved at once, sparkle sound); a wrong one
  // is a gentle "try again" with the same question (the wrong button greys out, nothing is lost). Asks the questions still missing (5 - counter).
  async function runMathsQuiz(cast) {
    const m = () => getVillageQuests(progress).quests.maths;
    let cfg = DEFAULT_MATHS; // T105: the owner's public/story/village-maths.txt (a missing / broken file = the defaults)
    try { const res = await fetch(`${import.meta.env.BASE_URL}story/village-maths.txt`, { cache: "no-cache" }); if (res.ok) cfg = parseMaths(await res.text()); } catch (e) { cfg = DEFAULT_MATHS; }
    const run = createQuiz({ seed: 1 + Math.floor(Math.random() * 100000), total: Math.min(cfg.count, QUEST_DEFS.maths.goal - m().count), cfg });
    await story.quiz(async ({ ask, note }) => {
      let wrong = [];
      while (run.question) {
        const pick = await ask({ who: "child", text: run.question.text, choices: run.question.options, cast, disabled: wrong });
        if (pick < 0) return; // Selesai: the counter stays
        const r = answerQuiz(run, pick);
        if (r.result === "right") {
          questStep("maths");
          saveVillageQuests(progress);
          refreshQuestHud();
          sfx.gem();
          wrong = [];
          await note({ who: "child", text: "Benar! Hebat, Mikha!", cast });
        } else if (r.result === "wrong") {
          sfx.button();
          wrong = wrong.concat(pick);
          await note({ who: "child", text: "Hmm, coba lagi ya!", cast });
        }
      }
    });
  }
  // T104: the cooking memory game (adult woman #1). A DOM overlay over the frozen game (she is in a dialog: talkIdx >= 0, no pause). 12 cards,
  // tap / click, arrows + Enter / Space / E, pad d-pad + A / Y; Selesai / Esc closes. T105: THREE rounds, each a fresh deal of 6 pairs with its
  // own ingredient set; the quest counter counts finished rounds (saved at once). Between rounds "Bagus!" + "Lanjut"; after round 3
  // "Supnya siap!" and the overlay closes by itself. Selesai keeps the finished rounds; the round in progress starts again next time.
  let memUi = null, memCur = null; // memCur = { flip(i), finish() } of the run that is open now (the overlay is built once)
  function runCooking() {
    return new Promise((resolve) => {
      if (!memUi) memUi = createMemoryUi(UI_ROOT(), { onFlip: (i) => { if (memCur) memCur.flip(i); }, onClose: () => { if (memCur) memCur.finish(); }, onNext: () => { if (memCur && memCur.next) memCur.next(); } });
      const goal = QUEST_DEFS.cook.goal;
      const cnt = () => getVillageQuests(progress).quests.cook.count;
      let memOn = true, between = false, hideT = 0, doneT = 0, cursor = 0, poll = 0, run = null;
      const onKey = (e) => { if (e.code === "Escape") { e.preventDefault(); e.stopPropagation(); finish(); } };
      function finish() {
        if (!memOn && !between && !memUi.isOpen()) return;
        memOn = false; between = false; memCur = null;
        clearTimeout(hideT); clearTimeout(doneT); clearInterval(poll);
        window.removeEventListener("keydown", onKey, true);
        setDirCapture(false);
        memUi.close();
        refreshQuestHud();
        takeInteractPress(); takeShootPress();
        resolve();
      }
      function deal() { // a fresh board for the round after the finished ones
        const round = Math.min(goal - 1, cnt());
        run = createMemory({ seed: 1 + Math.floor(Math.random() * 100000), round });
        memOn = true; between = false;
        memUi.setRound(round + 1, goal, setOfRound(round).name);
        memUi.setCount(cnt(), goal);
        memUi.render(run);
        cursor = 0; memUi.setCursor(cursor);
      }
      function memFlip(i) {
        if (!memOn) return;
        const r = flipCard(run, i);
        if (r.result === "none") return;
        cursor = i; memUi.setCursor(i); // a tap moves the key cursor too
        if (r.result === "flip") sfx.button();
        else if (r.result === "match") {
          sfx.gem();
          memUi.sparkle(r.a, r.b);
          if (memoryDone(run)) { // the round is finished: +1 round (saved at once)
            memOn = false;
            questStep("cook");
            saveVillageQuests(progress);
            memUi.setCount(cnt(), goal);
            if (cnt() >= goal) { memUi.showDone(); sfx.checkpoint(); doneT = setTimeout(finish, 2400); }
            else { between = true; sfx.checkpoint(); doneT = setTimeout(() => { if (between) memUi.showBetween(); }, 700); }
          }
        } else if (r.result === "mismatch") {
          hideT = setTimeout(() => { hideMismatch(run); memUi.render(run); }, 1000);
        }
        memUi.render(run);
      }
      function nextRound() { // "Lanjut"
        if (!between) return;
        clearTimeout(doneT);
        memUi.hideBetween();
        deal();
      }
      memCur = { flip: memFlip, finish, next: nextRound };
      refreshQuestHud(); // hides the list while the overlay is open
      memUi.open(cnt(), goal);
      if (cnt() >= goal) { memOn = false; run = createMemory({ round: goal - 1, found: 6 }); memUi.setRound(goal, goal, setOfRound(goal - 1).name); memUi.render(run); memUi.showDone(); doneT = setTimeout(finish, 1800); }
      else deal();
      setDirCapture(true);
      takeInteractPress(); takeShootPress();
      window.addEventListener("keydown", onKey, true);
      poll = setInterval(() => { // keys / pad: the cursor and the confirm press (the world is frozen meanwhile)
        takeInteractPress(); takeShootPress();
        if (!memOn) { takeDirPresses(); if (takeConfirmPress() && between && memUi.betweenShown()) nextRound(); return; }
        for (const d of takeDirPresses()) { cursor = moveCursor(cursor, d, memUi.cols()); memUi.setCursor(cursor); }
        if (takeConfirmPress()) memFlip(cursor);
      }, 40);
    });
  }
  // The key-art scene of a talk (T100): same fades as the boss scenes. The world stands still ("paused", no menu) meanwhile.
  // onBlack (T123): runs after the scene while the screen is still black (the elder's first talk starts the quests there, so
  // Mikoy comes back in the winter jacket).
  async function playTalkScene(script, onBlack = null) {
    busy = true;
    setState("paused");
    await fader.fadeOut(FADE_MS);
    try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); }
    if (!stage) { busy = false; return; }
    if (onBlack) { try { onBlack(); } catch (e) { console.error("[Super Koy] after-scene step failed", e); } }
    takeShootPress(); takeInteractPress();
    setState("playing");
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
  }
  // T102: the fishing minigame. While the fish quest is active (Granny explained it) the bridge crest is the fishing spot: a gold rod badge
  // floats over it (DOM only, no 3D cost); standing in it shows the interact button (rod icon). Opening the overlay freezes Mikoy (the world
  // keeps running, music plays on, the pause button / Start / Esc are blocked: Selesai or Esc closes it). Arrows come to the ring; ~8 good
  // taps = a fish (quest counter +1, saved at once); 3 fish = the counter is full (the overlay closes by itself). Nothing is ever lost.
  const fishActive = () => { const q = getVillageQuests(progress); return !!stage && stage.kind === "area" && q.stage === "questsActive" && q.quests.fish.state === "active"; };
  // Returns true while she stands in the spot (the button / hint are then the fishing ones).
  function updateFish() {
    if (!fishSpot || !fishActive()) { hud.setFishMark(null); return false; }
    const usable = state === "playing" && !busy && talkIdx < 0 && stage.world.groundedAt(pos);
    const near = usable && Math.hypot(pos.x - fishSpot.x, pos.z - fishSpot.z) < 1.5;
    hud.setFishMark(near || busy ? null : toScreen({ x: fishSpot.x, y: fishSpot.y + 2.1, z: fishSpot.z }));
    if (!near) return false;
    gateUi(true, toScreen({ x: fishSpot.x, y: fishSpot.y + 2.5, z: fishSpot.z }), "fish");
    if (takeInteractPress()) openFishing();
    return true;
  }
  function openFishing() {
    if (!fishUi) fishUi = createFishingUi(UI_ROOT(), { onTap: (dir) => { if (fishOn) fishTap(dir); }, onClose: () => closeFishing() });
    fishRun = createFishing({ meter: fishMeterKeep, seed: 1 + Math.floor(Math.random() * 100000) });
    fishOn = true; fishCatchT = 0;
    gateUi(false); hud.setFishMark(null);
    takeShootPress(); takeInteractPress();
    setDirCapture(true);
    refreshQuestHud(); // hides the list while the overlay is open
    fishUi.open(getVillageQuests(progress).quests.fish.count, QUEST_DEFS.fish.goal);
    fishUi.render(fishRun);
  }
  function closeFishing() {
    if (!fishOn) return;
    fishMeterKeep = fishRun && !fishRun.caught ? fishRun.meter : 0; // the progress so far on this fish is kept
    fishOn = false; fishRun = null; fishCatchT = 0;
    setDirCapture(false);
    if (fishUi) fishUi.close();
    takeInteractPress(); takeShootPress();
    refreshQuestHud();
  }
  function fishTap(dir) {
    if (!fishRun || fishCatchT > 0) return;
    const r = tapFishing(fishRun, dir);
    fishUi.tapFlash(dir, r.result);
    if (r.result !== "hit") { sfx.miss(); return; } // wrong fish / nothing near: the soft flat horn (T105), no penalty
    sfx.hit();
    if (!r.caught) { fishUi.render(fishRun); return; }
    const q = getVillageQuests(progress);
    questStep("fish");
    saveVillageQuests(progress);
    sfx.gem();
    sparkles.burst(fishSpot.x, fishSpot.y + 1.4, fishSpot.z, 16);
    fishUi.showCatch(q.quests.fish.count, QUEST_DEFS.fish.goal);
    fishCatchT = 2.2; fishMeterKeep = 0;
    fishUi.render(fishRun);
  }
  function updateFishing(dt) {
    takeInteractPress(); takeShootPress();
    for (const dir of takeDirPresses()) fishTap(dir);
    if (!fishOn) return;
    if (fishCatchT > 0) {
      fishCatchT -= dt;
      if (fishCatchT <= 0) {
        fishUi.hideCatch();
        if (fishActive()) nextFish(fishRun); else { closeFishing(); return; } // 3 / 3: done, back to the bridge
      }
    }
    if (stepFishing(fishRun, dt).some((e) => e.type === "pass")) sfx.miss(); // a fish that slides by unhit just goes away (T105: soft horn)
    fishUi.render(fishRun);
  }
  // T126: one step of a quest activity (logic/quests.js stepQuest). The step that fills the counter queues the giver's thanks: they play in
  // the dialog box as soon as no dialog / minigame overlay is open (playThanks, frame loop), without walking back to the giver.
  function questStep(id) {
    const r = stepQuest(getVillageQuests(progress), id, 1);
    if (r.thanks && !pendingThanks.includes(id)) pendingThanks.push(id);
    return r.count;
  }
  function playThanks() {
    if (!pendingThanks.length || !villagers || state !== "playing" || busy || talkIdx >= 0 || fishOn || memCur) return;
    const id = pendingThanks.shift();
    const t = thanksTalk(getVillageQuests(progress), id);
    if (!t) return; // already thanked
    const i = villagers.list.findIndex((v) => v.type === t.giver.type && v.copy === t.giver.copy);
    if (i >= 0) openTalk(i); // routeTalk -> giver-done: the closing lines, then after "thank" (tick, sound, list)
    else applyTalkResult("thank", id);
  }
  // The state change a finished talk makes (route.after of routeTalk), saved at once.
  function applyTalkResult(after, quest) {
    if (!after) return;
    const q = getVillageQuests(progress);
    let changed = false;
    if (after === "start") changed = startQuests(q);
    else if (after === "accept") changed = acceptQuest(q, quest);
    else if (after === "thank") { changed = thankQuest(q, quest); if (changed) { sfx.gem(); } }
    else if (after === "openGate") changed = openQuestGate(q);
    if (!changed) return;
    saveVillageQuests(progress);
    refreshQuestHud();
    refreshWood(); // T101: the woodcutter's explanation (offered -> active) makes the trees appear
    if (after === "openGate") applyGate(true);
    if (after === "start") applyOutfit(); // T123: the elder gave her the warm jacket
  }
  // The quest list shows in the village after the elder's first talk.
  function refreshQuestHud() {
    const q = getVillageQuests(progress);
    hud.setQuests(stage && stage.kind === "area" && showsList(q) && !fishOn && !memCur ? questRows(q) : null);
  }
  // The north gate follows the saved quests: open = no door slab in the collision, the arch region in the clamp, the leaves swung out.
  // animate: the leaves swing over ~1.6 s (frame loop); otherwise they jump to their place.
  function applyGate(animate) {
    if (!stage || stage.kind !== "area") return;
    const open = isGateOpen(getVillageQuests(progress));
    if (open !== gateOpenNow) {
      gateOpenNow = open;
      stage.areaBounds.gateOpen = open;
      rebuildWorld();
    }
    if (!animate) { gateDoorT = open ? 1 : 0; setGateDoors(scene, gateDoorT); }
  }
  // The walkable world = the stage pieces (without the gate's door slab once open) + the standing quest trees. T101.
  function rebuildWorld() {
    const base = gateOpenNow ? stage.pieces.filter((p) => p.tag !== "gate-door") : stage.pieces;
    stage.world = createWorld({ player: config.player, pieces: woodRun ? base.concat(solidTrees(woodRun).map(woodTreePiece)) : base, movers: [] });
  }
  // T101: the woodcutter's trees stand while the wood quest is active (explained, not yet full). A run starts from the saved counter
  // (trees left = 5 - counter) and keeps its chopped trees until the quest stops being active; refreshWood() is safe to call any time.
  function refreshWood() {
    if (!stage || stage.kind !== "area" || !woodView) return;
    const q = getVillageQuests(progress), w = q.quests.wood;
    const active = q.stage === "questsActive" && w.state === "active";
    if (active && !woodRun) { woodRun = createWoodRun(woodSpots, w.count); woodView.setVisible(true); rebuildWorld(); }
    else if (!active && woodRun) { woodRun = null; woodView.setVisible(false); hud.setTreeBars([]); rebuildWorld(); }
  }
  // Per frame while playing: chop timers, bundle pickups, the HP bars, the meshes.
  function updateWood(dt) {
    if (!woodRun) return;
    woodTime += dt;
    const before = solidTrees(woodRun).length;
    stepWood(woodRun, dt);
    const got = collectBundles(woodRun, pos);
    for (let i = 0; i < got; i++) {
      questStep("wood");
      sfx.gem();
      saveVillageQuests(progress);
      refreshQuestHud();
    }
    if (solidTrees(woodRun).length !== before) rebuildWorld();
    woodView.update(woodRun, woodTime);
    hud.setTreeBars(barTrees(woodRun).map((t) => { const sp = toScreen({ x: t.x, y: 3.9, z: t.z }); return sp ? { frac: treeFrac(t), x: sp.x, y: sp.y } : null; }).filter(Boolean));
    if (getVillageQuests(progress).quests.wood.state !== "active") refreshWood(); // 5/5: the trees go away
  }
  function stepGateDoors(dt) {
    const target = gateOpenNow ? 1 : 0;
    if (gateDoorT === target) return;
    gateDoorT = target > gateDoorT ? Math.min(target, gateDoorT + dt / 1.6) : Math.max(target, gateDoorT - dt / 1.6);
    setGateDoors(scene, gateDoorT);
  }
  // T107: she walked into the cave mouth beyond the open north gate (T100 had the gate itself as the trigger): the Snow Mountain map is unlocked,
  // then the real Snow Mountain loads if its stage file exists, else the stage clear menu shows with the coming-soon line (no Next).
  function enterCave() {
    gateWalked = true;
    setSnowMapUnlocked(progress, true);
    sparkles.burst(pos.x, pos.y + 1.2, pos.z, 18);
    sfx.checkpoint();
    gateUi(false);
    if (caveDestination(progress.snowMapUnlocked, snowFile) === "snow") { setState("paused"); startStage("snow"); return; }
    music.fadeOut(1.2);
    setState("clear");
    showClear(stage.id, 0, 0, true, true);
  }
  // T100 dev panel: quest actions ("start", a quest id, "all", "reset"). Returns a short status text for the panel.
  // T123: Mikoy's outfit follows the saved progress (logic/outfit.js); ?outfit=dress|winter overrides it (dev, not saved).
  function applyOutfit() {
    mikoy.setOutfit(outfitOverride(location.search) || (stage ? outfitFor(progress, stage.id) : "dress"));
  }
  function devQuest(action) {
    let q = getVillageQuests(progress);
    if (action === "reset") { fishMeterKeep = 0; resetVillageQuests(progress); applyGate(false); refreshQuestHud(); refreshWood(); applyOutfit(); return "Quests reset"; }
    if (q.stage === "notStarted") startQuests(q);
    if (action !== "start") for (const id of QUEST_IDS) if (action === "all" || action === id) completeQuest(q, id);
    saveVillageQuests(progress);
    applyGate(false);
    refreshQuestHud();
    refreshWood();
    applyOutfit(); // T123: the quests started: the winter jacket
    q = getVillageQuests(progress);
    return `Quests: ${q.stage} (${QUEST_IDS.map((id) => `${id} ${q.quests[id].state}`).join(", ")})`;
  }

  // fromBoss (T76: a stage whose boss end scenes already played): no outro here, the screen only fades to black and back.
  function finishStage(fromBoss) {
    if (stage.returnTo) { returnFromSpoke(); return; } // T135: a Dessert Town spoke: back to the hub at its gate, no Stage Clear
    completeStage(progress, stage.id);
    clearCheckpoint(progress, stage.id); // T66: stage cleared, nothing to continue
    const found = gems ? gems.found() : 0, total = gems ? gems.total() : 0;
    recordGems(progress, stage.id, found);
    music.fadeOut(1.2);
    setState("clear");
    showClear(stage.id, found, total, fromBoss);
  }

  // T135: the end gate of a Dessert Town spoke: keep the sugar drops (gems) and the key, forget the spoke's checkpoint, then load the hub at
  // this spoke's gate with a short banner. No completeStage("candy") (only the future boss gate finishes Dessert Town).
  function returnFromSpoke() {
    const r = spokeReturn(stage.id, stage.returnTo, stage.key, keyGot);
    recordGems(progress, stage.id, gems ? gems.found() : 0);
    clearCheckpoint(progress, stage.id);
    const sp = spokeOf(stage.id), fresh = sp ? markSpokeDone(progress, sp.n) : false; // T137e: left through its end gate = completed (true the first time only); before the key, which also counts as done
    if (r.keyN) collectKey(progress, r.keyN);
    if (statLog) statLog(`[spoke] ${stage.id} -> ${r.stage} @ ${r.spawn} (${r.banner})`);
    setState("paused"); // the world stands still under the fade
    startStage(r.stage, { skipStory: true, spawn: r.spawn, banner: r.banner, lightGate: fresh && sp ? sp.n : 0 });
  }

  // T135: a gentle banner over the game for a few seconds (no button, nothing to press). One element, reused.
  let bannerEl = null, bannerTimer = 0;
  function showBanner(text) {
    if (!bannerEl) {
      bannerEl = document.createElement("div");
      bannerEl.className = "dessert-banner";
      bannerEl.style.cssText = "position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:40;padding:12px 28px;border-radius:999px;background:rgba(255,246,230,.92);color:#B0507A;font:700 clamp(20px,4.2vw,34px)/1.2 system-ui,sans-serif;box-shadow:0 4px 18px rgba(176,80,122,.28);border:3px solid #F6C445;pointer-events:none;opacity:0;transition:opacity .6s ease;white-space:nowrap";
      UI_ROOT().append(bannerEl);
    }
    bannerEl.textContent = text;
    clearTimeout(bannerTimer);
    requestAnimationFrame(() => { bannerEl.style.opacity = "1"; });
    bannerTimer = setTimeout(() => { bannerEl.style.opacity = "0"; }, 2800);
  }

  // T135: a hub spoke gate. In front of its arch (grounded, playing, not riding) the interact button + gate hint show; a press (touch, E / Enter,
  // pad Y) sparkles and loads that spoke (startStage fades; no story). Returns true while the button is the gate's.
  function updateHubGate() {
    if (!hubRun || hubRun.ride || state !== "playing" || busy || !stage.world.groundedAt(pos)) return false;
    const g = hubGateAt(stage.hub.gates, pos);
    const sp = g && spokeOfGate(g.id);
    if (!sp) return false;
    gateUi(true, toScreen(gateOpening(g.goal, 3.1)));
    if (takeInteractPress()) {
      const o = gateOpening(g.goal, 1.7);
      sparkles.burst(o.x, o.y, o.z, 18);
      sfx.checkpoint();
      gateUi(false);
      if (statLog) statLog(`[hub] gate ${g.id} -> ${sp.id}`);
      setState("paused");
      startStage(sp.id, { skipStory: true });
    }
    return true;
  }
  // T154: the giant balloon on Tier 3 follows the saved story step (dessertBalloonShown: 5): its 3 meshes (look.setBalloon: only switched on,
  // built before the shader warm-up) and its colliders (the basket wall, the pegs, the mooring ropes: hubPlan.js balloonPlan) in a world rebuilt
  // with them (the lift cabin stays its mover; main drives its time every frame). Live: every hub load, the scene's black screen, the dev Step buttons.
  function applyBalloon() {
    if (!stage || stage.kind !== "hub" || !stage.hub.balloon || !stage.look) return;
    const on = dessertBalloonShown(getDessertStory(progress));
    stage.look.setBalloon(on);
    if (!!stage.balloonOn === on) return;
    stage.balloonOn = on;
    stage.world = createWorld({ player: config.player, pieces: on ? stage.pieces.concat(stage.hub.balloon.pieces) : stage.pieces, movers: [stage.hub.lift.mover] });
    if (statLog) statLog(`[hub] balloon ${on ? "shown" : "hidden"}`);
  }
  // T154: at the balloon (shown: inside the basket or next to it, grounded, playing) the interact button + hint (over the burner) show.
  // T157: a press (touch, E / Enter, pad Y) asks in the gold dialog box "Terbang ke istana Magic Puppupping?" with the T103 answer buttons
  // (story.quiz + ask): "Ya, terbang!" starts the take-off, "Nanti dulu" (also Esc / pad B) closes it and nothing happens. She stands still and
  // there is no pause while it is open. The line is Koy's (her name tag): the box's narrator look has no buttons (story.js ask always tags).
  const BALLOON_ASK = "Terbang ke istana Magic Puppupping?", BALLOON_YES = "Ya, terbang!", BALLOON_LATER = "Nanti dulu";
  const BALLOON_ZONE = "candy-sky"; // the sky zone (T156): it starts from the beginning with its instructions
  const KOY_CAST = { mikha: { name: "Mikha", alias: "Super Koy", color: "#ffd54a" } }; // (cast.txt's entry; used when it cannot be read)
  function updateBalloon() {
    const b = stage && stage.kind === "hub" && stage.balloonOn ? stage.hub.balloon : null;
    if (!b || !hubRun || hubRun.ride || state !== "playing" || busy || !stage.world.groundedAt(pos) || !atBalloon(b, pos)) return false;
    if (balloonAsk) { takeInteractPress(); return true; } // (the button stays hidden while she is asked)
    gateUi(true, toScreen({ x: b.x, y: b.y + BALLOON.envelope.mouthY - 0.3, z: b.z }));
    if (takeInteractPress()) {
      sfx.button();
      askBalloon();
    }
    return true;
  }
  async function askBalloon() {
    if (balloonAsk) return;
    balloonAsk = true;
    gateUi(false);
    const at = stage;
    let pick = -1;
    try {
      let cast = KOY_CAST;
      try { const sc = await loadStory("candy-elder-step5", import.meta.env.BASE_URL); if (sc && sc.cast && sc.cast.mikha) cast = sc.cast; } catch (e) { cast = KOY_CAST; }
      if (stage === at && state === "playing") pick = await story.quiz(({ ask }) => ask({ who: "mikha", text: BALLOON_ASK, choices: [BALLOON_YES], closeLabel: BALLOON_LATER, cast }));
    } catch (e) { console.error("[Super Koy] balloon question failed", e); pick = -1; }
    finally { balloonAsk = false; }
    takeInteractPress(); takeShootPress(); // taps made during the question are not for the world
    if (statLog) statLog(`[hub] balloon: ${pick === 0 ? BALLOON_YES : BALLOON_LATER}`);
    if (pick === 0 && stage === at) startTakeoff();
  }
  // T157: the take-off (balloonGeo.js TAKEOFF / takeoffAt: lock, the ropes drop, the flame grows + whoosh, the rise, the fade, the zone loads).
  // It runs as a hub ride ("takeoff": input locked, no collision; the lift and the residents go on), on the game clock, so pause stops it
  // (the pause button stays; the jump / shoot / interact buttons are hidden). The fade is startStage's own, with the rise still going under it.
  // The hub balloon is rebuilt on its pegs at the next hub load (after the zone's end menu: back on Tier 3).
  const takingOff = () => !!(hubRun && hubRun.ride && hubRun.ride.kind === "takeoff");
  function startTakeoff() {
    if (!hubRun || hubRun.ride || !stage || stage.kind !== "hub" || !stage.balloonOn || state !== "playing" || busy) return false;
    const b = stage.hub.balloon, ch = stage.hub.cherry || { x: 0, z: 0 };
    hubRun.ride = { kind: "takeoff", t: 0, from: { x: pos.x, y: pos.y, z: pos.z }, yaw0: yaw, face: Math.atan2(ch.x - b.x, ch.z - b.z), cam0: { x: cam.position.x, y: cam.position.y, z: cam.position.z }, look0: { x: camLook.x, y: camLook.y, z: camLook.z }, air: false, ropes: false, whoosh: false, rising: false, leaving: false };
    ctrl.vx = ctrl.vy = ctrl.vz = 0; ctrl.jumping = false;
    shootHeld = false;
    gateUi(false);
    hud.setStickOnly(true); takeoffHud = true;
    takeoffLog = [{ t: 0, ev: "lock", at: Math.round(performance.now()) }]; // (at: the page clock, ms: the shot tools match the shader log to it)
    stage.look.setBalloonTakeoff(takeoffAt(0));
    if (statLog) statLog("[hub] balloon take-off: lock");
    return true;
  }
  function takeoffStep(R, dt) {
    if (!hubRun.hold) R.t += dt;
    const b = stage.hub.balloon, p = takeoffAt(R.t), f = takeoffFeet(b, R.from, p);
    pos.x = f.x; pos.y = f.y; pos.z = f.z;
    ctrl.vx = ctrl.vy = ctrl.vz = 0; ctrl.jumping = false;
    R.air = f.air; airTime = 0; wasAir = 0; wasJumping = false;
    const e = p.hop * p.hop * (3 - 2 * p.hop);
    yaw = R.yaw0 + angleDiff(R.yaw0, R.face) * e; player.rotation.y = yaw; // she turns to the cherry while she steps to the centre
    player.position.set(pos.x, pos.y + half, pos.z);
    stage.look.setBalloonTakeoff(p);
    const mark = (ev) => { takeoffLog.push({ t: +R.t.toFixed(3), ev, at: Math.round(performance.now()) }); if (statLog) statLog(`[hub] balloon take-off: ${ev} (t ${R.t.toFixed(2)} s)`); };
    if (!R.ropes && p.drop > 0) { R.ropes = true; mark("ropes"); for (const pg of b.pegs) sparkles.burst(pg.knob.x, pg.knob.y + 0.1, pg.knob.z, 4); }
    if (!R.whoosh && p.whoosh) { R.whoosh = true; sfx.whoosh(); mark("whoosh"); }
    if (!R.rising && p.rise > 0) { R.rising = true; mark("rise"); }
    if (!R.leaving && p.fade && !busy) {
      R.leaving = true;
      mark("fade");
      startStage(BALLOON_ZONE, { skipStory: true }); // (its own fade to black, then the load; the rise goes on under the fade)
    }
  }
  // The camera: from where it was, it goes TAKEOFF.camBack m further back and camUp x the rise up, and its look moves from her to camLook m
  // over the rising basket floor (TAKEOFF.camT): the whole balloon stays in view while it goes up.
  function takeoffCamera() {
    const R = hubRun.ride, b = stage.hub.balloon, p = takeoffAt(R.t), k = p.cam, c0 = R.cam0, l0 = R.look0;
    const dx = c0.x - l0.x, dz = c0.z - l0.z, dl = Math.hypot(dx, dz) || 1, back = TAKEOFF.camBack * k;
    cam.position.set(c0.x + (dx / dl) * back, c0.y + TAKEOFF.camUp * p.rise, c0.z + (dz / dl) * back);
    const ty = b.y + p.rise + TAKEOFF.camLook;
    camLook.set(l0.x + (b.x - l0.x) * k, l0.y + (ty - l0.y) * k, l0.z + (b.z - l0.z) * k);
    cam.setTarget(camLook);
    const pp = player.position;
    Object.assign(SEE_THROUGH, { cx: cam.position.x, cy: cam.position.y, cz: cam.position.z, mx: pp.x, my: pp.y + 0.4, mz: pp.z, feetY: pp.y - half });
  }
  // ---- T161: Magic Puppupping's castle (stage candy-castle; design team/plans/castle-boss.md 1.3) ----
  // The walkable world = the stage pieces (+ the checkpoint totems, the parked gate) + the door: shut = one slab in the opening, open = the two
  // leaves' colliders against the hallway walls (castlePlan.js castleDoorPieces). Rebuilt when the door changes.
  function applyCastleWorld() {
    if (!castleRun || !stage) return;
    stage.world = createWorld({ player: config.player, pieces: stage.pieces.concat(gatePieces(stage.goal), castleDoorPieces(castleRun.L, castleRun.open)), movers: stage.moverDefs }); // (T166: no friend collider: he flew away)
  }
  // In front of the shut door (grounded, playing): the interact button + hint (over the 5 keyholes) show; a press (touch, E / Enter, pad Y) starts
  // the key sequence. At the moored balloon: "Pulang ke Kota Permen?" (T157-style; T163 makes it the ending). True while the button is ours.
  function updateCastleUse() {
    const C = castleRun;
    if (C && C.talking) return true; // T163: a castle dialog is open
    if (!C || state !== "playing" || busy || C.seq || C.asking || !stage.world.groundedAt(pos)) return false;
    if (puppRun && puppRun.done && nearCastleReplay(C.L, pos)) { // T166: the replay point on the empty stage (its glowing star): "Main pertunjukan sulap lagi?"
      const sp = castleReplaySpot(C.L);
      gateUi(true, toScreen({ x: sp.x, y: sp.y + 2.3, z: sp.z }));
      if (takeInteractPress()) { sfx.button(); askPuppReplay(); }
      return true;
    }
    if (!C.open && nearCastleDoor(C.L, pos)) {
      gateUi(true, toScreen({ x: 0, y: C.L.door.leafH + C.L.door.plaqueR + 0.7, z: C.L.front.z0 - 0.5 }));
      if (takeInteractPress()) startCastleDoor();
      return true;
    }
    const b = C.look.balloonPlan;
    if (b && atCastleBalloon(b, pos)) {
      gateUi(true, toScreen({ x: b.x, y: b.y + BALLOON.envelope.mouthY - 0.3, z: b.z }));
      if (takeInteractPress()) { sfx.button(); if (puppRun && !puppRun.done) openCastleTalk("candy-castle-tied"); else askCastleBalloon(); } // T163: her ribbon ties it until the show is won
      return true;
    }
    return false;
  }
  // The 5 keys fly out of Koy one by one into their holes, each turns with a chime, the plaques glow, the leaves swing in (castlePlan.js DOOR_SEQ,
  // about 6 s on the game clock: pause stops it). Controls are locked (she faces the door; the touch buttons hide, pause stays). Saved at the end.
  function startCastleDoor() {
    const C = castleRun;
    if (!C || C.seq || C.open) return false;
    C.seq = { t: 0, from: { x: pos.x, y: pos.y + 0.85, z: pos.z + 0.2 }, hold: false };
    ctrl.vx = ctrl.vy = ctrl.vz = 0; ctrl.jumping = false; shootHeld = false;
    yaw = 0; player.rotation.y = 0;
    gateUi(false);
    hud.setStickOnly(true); C.hud = true;
    sfx.checkpoint();
    if (statLog) statLog("[castle] door: the keys fly");
    return true;
  }
  function updateCastle(dt) {
    const C = castleRun;
    if (C.seq) {
      const t0 = C.seq.t;
      if (!C.seq.hold) C.seq.t += dt;
      const t1 = C.seq.t, S = doorSeqAt(t1);
      for (const e of doorSeqEvents(t0, t1)) {
        if (e.type === "keyOut") sfx.button();
        else if (e.type === "keyIn") { const h = C.look.holes[e.i]; sfx.crystal(e.i); sfx.gem(); sparkles.burst(h.x, h.y, h.z - 0.4, 10); }
        else if (e.type === "unlock") sfx.crystalDone();
        else if (e.type === "swing") { sfx.rockCrush(); sparkles.burst(0, 2.4, C.L.door.z - 0.8, 18); sparkles.burst(0, 4.2, C.L.door.z - 0.8, 10); }
        if (statLog) statLog(`[castle] door: ${e.type}${e.i !== undefined ? " " + (e.i + 1) : ""} (t ${t1.toFixed(2)} s)`);
      }
      C.look.setDoor(S, C.seq.from);
      if (S.done) finishCastleDoor();
    }
    C.look.update(dt, { camera: cam });
  }
  function finishCastleDoor() {
    const C = castleRun;
    C.seq = null; C.open = true;
    setCastleDoor(progress, true);
    C.look.setDoor(true);
    applyCastleWorld();
    if (C.hud) { hud.setStickOnly(false); C.hud = false; }
    takeInteractPress(); takeShootPress();
    if (statLog) statLog("[castle] door: open (saved)");
  }
  // T161 dev ("Castle door shut / open", the debug hook): saved; live in the castle (the leaves, the keys, the collision world)
  function devCastleDoor(open) {
    setCastleDoor(progress, open);
    if (castleRun && !castleRun.seq) { castleRun.open = open; castleRun.look.setDoor(open); applyCastleWorld(); }
    return open ? `Castle door open (saved${castleRun ? ", live" : ""})` : `Castle door shut (saved${castleRun ? ", live" : ""})`;
  }
  const CASTLE_ASK = "Pulang ke Kota Permen?", CASTLE_YES = "Ya, pulang!";
  const RIVER_BANNER = "Sungai cokelat bersih lagi!"; // T163: the hub's one-time banner after the Magic Show
  // T163: a short castle dialog in the gold box over the live game (the tied balloon): she stands still meanwhile (the
  // sign post pattern: talkIdx >= 0 freezes her and keeps the pause menu shut)
  async function openCastleTalk(id) {
    const C = castleRun;
    if (!C || C.talking) return;
    C.talking = true; talkIdx = 9000;
    gateUi(false);
    takeShootPress();
    try {
      const script = await loadStory(id, import.meta.env.BASE_URL);
      if (script && (script.steps.some((st) => st.type === "say") || script.errors.length)) await story.talk(script);
    } catch (e) { console.error("[Super Koy] castle dialog failed", e); }
    if (castleRun === C) C.talking = false;
    talkIdx = -1;
    takeInteractPress(); takeShootPress();
    if (statLog) statLog(`[castle] talk ${id} done`);
  }
  // T166 (owner 2026-12-30: no friend talk; the owner still wants to replay the fight): the replay point in the middle of the empty stage (after
  // the show and on later visits) asks "Main pertunjukan sulap lagi?" (a narrator question: no name tag) -> yes = fade -> the castle again at
  // the theatre entrance with the Magic Show ready to run once more (castleReplay: he is back for the fight; the saved flags stay).
  const REPLAY_ASK = "Main pertunjukan sulap lagi?", REPLAY_YES = "Ya, main lagi!";
  const NARRATOR_ASK = { narrator: { name: "", alias: "", color: "#ffd54a" } };
  async function askPuppReplay() {
    const C = castleRun, at = stage;
    if (!C || C.asking || C.talking) return;
    C.asking = true;
    gateUi(false);
    let pick = -1;
    try {
      if (stage === at && state === "playing") pick = await story.quiz(({ ask }) => {
        const p = ask({ who: "narrator", text: REPLAY_ASK, choices: [REPLAY_YES], closeLabel: BALLOON_LATER, cast: NARRATOR_ASK });
        const box = document.querySelector(".story-box"); if (box) box.classList.add("narrator"); // (the narrator's look: no name tag)
        return p;
      });
    } catch (e) { console.error("[Super Koy] replay question failed", e); pick = -1; }
    finally { if (castleRun === C) C.asking = false; }
    takeInteractPress(); takeShootPress();
    if (statLog) statLog(`[castle] replay: ${pick === 0 ? REPLAY_YES : BALLOON_LATER}`);
    if (pick === 0 && stage === at && !busy) {
      setState("paused");
      startStage(CASTLE_STAGE, { skipStory: true, checkpoint: 1, castleReplay: true });
    }
  }
  // T163 dev ("Castle done / not done"): the Magic Show won (the river clean, the arrival seen) or not yet (the river polluted again); saved, the
  // castle shows it on its next load, the hub's river at once
  function devCastleDone(on) {
    setCastleFlag(progress, "castleDone", on === true);
    if (on) setCastleFlag(progress, "castleArrived", true); else setCastleFlag(progress, "castleHome", false);
    applyRiverClean(setDessertRiverClean(progress, on === true));
    return on ? "Castle done: Puppupping flew away, the river is clean (saved; the castle shows it next load)" : "Castle not done: the Magic Show waits, the river is polluted (saved)";
  }
  async function askCastleBalloon() {
    const C = castleRun;
    if (!C || C.asking) return;
    C.asking = true;
    gateUi(false);
    const at = stage;
    let pick = -1;
    try {
      let cast = KOY_CAST;
      try { const sc = await loadStory("candy-elder-step5", import.meta.env.BASE_URL); if (sc && sc.cast && sc.cast.mikha) cast = sc.cast; } catch (e) { cast = KOY_CAST; }
      if (stage === at && state === "playing") pick = await story.quiz(({ ask }) => ask({ who: "mikha", text: CASTLE_ASK, choices: [CASTLE_YES], closeLabel: BALLOON_LATER, cast }));
    } catch (e) { console.error("[Super Koy] castle balloon question failed", e); pick = -1; }
    finally { if (castleRun === C) C.asking = false; }
    takeInteractPress(); takeShootPress();
    if (statLog) statLog(`[castle] balloon: ${pick === 0 ? CASTLE_YES : BALLOON_LATER}`);
    if (pick === 0 && stage === at && stage.returnTo && !busy) {
      setState("paused");
      startStage(stage.returnTo.stage, { skipStory: true, spawn: stage.returnTo.spawn || null });
    }
  }
  // T137e: the hub gate of a spoke finished for the first time lights up: its glow switches on and a small burst of sparkles goes up from the arch.
  function lightGateUp(n) {
    const g = stage.hub.gates[n - 1];
    if (!g) return;
    stage.look.setGlow(glowFlags(getDessertDone(progress), 0));
    for (const [d, ex] of [[1.7, 14], [3.1, 10], [4.2, 8]]) { const o = gateOpening(g.goal, d); sparkles.burst(o.x, o.y, o.z, ex); }
    sfx.gem();
    if (statLog) statLog(`[hub] gate ${g.id} lights up`);
  }
  // T135: the spoke key, once per frame: it spins and bobs; touching it picks it up (sparkles, a chime). Saved at the end gate.
  function updateKey() {
    const K = stage.key;
    K.update(gameTime);
    if (keyGot || !touchesKey(K.spot, pos, P.radius)) return;
    keyGot = true;
    K.setGot(true);
    sparkles.burst(K.spot.x, K.spot.y, K.spot.z, 22);
    sfx.checkpoint();
    sfx.gem();
    if (statLog) statLog(`[spoke] key ${K.n} picked up`);
  }

  // T70: Mikoy crossed the trigger line. The world stands still (state "paused", no menu) while the optional
  // forest-boss story plays; the fight starts when the screen is back. The story plays once per stage load.
  async function beginBossFight() {
    bossStarting = true;
    setState("paused");
    const wantStory = !bossStoryDone && !devOpts.skipStory;
    bossStoryDone = true;
    let script = null;
    if (wantStory) { try { script = await loadStory("forest-boss", import.meta.env.BASE_URL); } catch (e) { script = null; } }
    const hasStory = !!script && (script.steps.length > 0 || script.errors.length > 0);
    bossMusicOn = true; // T78: from here the boss track replaces the stage music (the story may have started it already)
    music.fadeOut();
    if (hasStory) {
      busy = true;
      await fader.fadeOut(FADE_MS);
      try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); }
    }
    if (!stage || !boss) { if (hasStory) busy = false; return; } // left the stage meanwhile
    bossMusic.start(); // no-op when the story already started it (one continuous playback)
    takeShootPress();
    setState("playing");
    arena.show(); // T71: the bear and the fence appear (behind the black while the screen fades back in)
    if (hasStory) {
      await nextFrames(2);
      await fader.fadeIn(FADE_MS);
      busy = false;
    }
    startBoss(boss);
    bossStarting = false;
  }

  // ---- T128: the Ice Wolf trial (rules: logic/wolfBoss.js T125; looks: actors/boss/wolfArena.js T127). Same steps as the bear (T70 / T71 / T76 /
  // T78 / T79): the trigger at the lake's arrival opening -> the snow-boss story (first fight of every stage load) -> the fight with the boss music
  // -> defeated: 2.5 s of happy wolf -> fade -> snow-outro -> back to play with the wolf sitting friendly at the lake side -> the gate clears the stage.
  const WOLF_KNOCK = { speed: 6.5, back: 2.5, hop: 4.5, time: 0.35 }; // the knock-back after a hit: m/s sideways / along, the hop's speed up, seconds
  const WOLF_END = 2.5; // s of the happy (defeated) wolf before the end scenes
  const wolfBarPt = { x: 0, y: 0, z: 0 }, wolfCrown = { x: 0, y: 0, z: 0 };
  async function beginWolfFight() {
    const W = wolfRun;
    W.starting = true;
    setState("paused");
    const jump = W.startRound > 1; // dev: start at round 3 / 4 (no story)
    const wantStory = !W.storyDone && !devOpts.skipStory && !jump;
    W.storyDone = true;
    let script = null;
    if (wantStory) { try { script = await loadStory("snow-boss", import.meta.env.BASE_URL); } catch (e) { script = null; } }
    const hasStory = !!script && (script.steps.length > 0 || script.errors.length > 0);
    bossMusicOn = true; // the boss track replaces the stage music (the story may have started it already: [music snow-boss])
    music.fadeOut();
    if (hasStory) {
      busy = true;
      await fader.fadeOut(FADE_MS);
      try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); }
    }
    if (!stage || wolfRun !== W) { if (hasStory) busy = false; return; } // left the stage meanwhile
    wolfMusic.start(); // no-op when the story already started it
    takeShootPress();
    setState("playing");
    W.arena.show(); // the wolf and the pillars appear (behind the black when a story played)
    W.cam = null;
    if (hasStory) {
      await nextFrames(2);
      await fader.fadeIn(FADE_MS);
      busy = false;
    }
    if (!stage || wolfRun !== W) return;
    W.WB.startWolfBoss(W.fight);
    if (jump) { // dev: straight into round 3 / 4 through the rules' own round start (the 2 s pause ends at the next step)
      const b = W.fight;
      for (const p of b.pillars) p.alive = false;
      b.phase = "pause"; b.round = W.startRound - 1; b.time = W.WB.WOLF.phasePause; b.wolf.state = "recover"; b.wolf.t = 2;
      W.startRound = 1;
    }
    applyCrystalWorld(); // the seals close the lake
    W.starting = false;
    if (statLog) statLog(`[wolf] fight start (story ${hasStory ? "played" : "skipped"}, round ${jump ? W.fight.round + 1 : 1})`);
  }
  // A magic shot reached a wolf-fight target (logic/wolfBoss.js damageWolfBoss): the crystal (dizzy), a lamp (T130: lights up with a rising chime:
  // the 1st, 2nd, 3rd ... lamp of the round sound higher), the wolf's body or armour (bounces: a small tink and a spark).
  function wolfShot(e) {
    const W = wolfRun, r = W.WB.damageWolfBoss(W.fight, e);
    if (r === "hit") { W.arena.flash("crystal"); sfx.hit(); }
    else if (r === "bounce") { W.arena.flash("body"); sfx.icicleShake(); sparkles.burst(e.x, e.y + 1.2, e.z, 4); }
    else if (r === "lit") { const n = W.fight.lamps.filter((l) => l.lit).length; sfx.crystal(n - 1); sparkles.burst(e.x, e.y + 1.6, e.z, 10); }
    if (statLog && r !== "ignored") statLog(`[wolf] shot ${e.wolf}${e.wolf === "lamp" ? " " + e.index : ""}: ${r}`);
    return r;
  }
  // Once per frame while playing: the rules, the events (hits, sounds), the visuals, the crystal target on the forehead, the end timer.
  function updateWolfFight(dt, feet) {
    const W = wolfRun, b = W.fight;
    W.breathWind = Math.max(0, W.breathWind - dt * 1.2);
    // the rules cut a step at 0.1 s: a slow frame (a phone at 5 fps) is split so the wolf keeps Mikha's pace
    const n = Math.max(1, Math.ceil(dt / 0.1 - 1e-6));
    for (let k = 0; k < n && !W.done; k++) {
      for (const ev of W.WB.updateWolfBoss(b, dt / n, feet, P.radius)) {
        if (statLog && ev.type !== "reaim") statLog(`[wolf] ${ev.type}${ev.round ? " " + ev.round : ""}${ev.source ? " " + ev.source : ""} t=${gameTime.toFixed(2)}`);
        if (ev.type === "hit") {
          const knock = wolfKnock(ev.source);
          const r = damagePlayer();
          if (r === "hurt") { W.knock = knock; if (stage.world.groundedAt(pos)) ctrl.vy = WOLF_KNOCK.hop; }
          if (state !== "playing" || r === "depleted") return;
        }
        else if (ev.type === "crash") sfx.rockCrush();
        else if (ev.type === "pillarBreak" || ev.type === "crack") sfx.icicleCrack();
        else if (ev.type === "phase") sfx.roar();
        else if (ev.type === "phaseDone") sfx.crystalDone();
        else if (ev.type === "breathWindup") sfx.icicleShake();
        else if (ev.type === "breath") W.breathWind = 0.9;
        else if (ev.type === "charge") W.breathWind = Math.max(W.breathWind, 0.5);
        else if (ev.type === "slide") sfx.land();
        else if (ev.type === "allLit") sfx.crystalDone(); // T130: every lamp lit: the armour starts to melt
        else if (ev.type === "armourMelt") { sfx.poof(); }
        else if (ev.type === "pillarsBack") sfx.crystal(0);
        else if (ev.type === "defeated" && W.end <= 0) W.end = WOLF_END;
      }
    }
    W.arena.update(dt, b, feet);
    if (!W.done && b.wolf.state === "dizzy") { // the crystal target sits on the drawn forehead crystal (T127 / T129)
      W.arena.crownPoint(wolfCrown);
      const t = b.crystalTarget;
      t.x = wolfCrown.x; t.z = wolfCrown.z; t.y = wolfCrown.y - 0.6; // bolts home at y + 0.6
    }
    applyCrystalWorld(); // the seals / pillars / lamps in the collision world (rebuilt only when they change)
    if (W.end > 0) { W.end -= dt; if (W.end <= 0) { W.end = 0; endWolfFight(); } }
  }
  // The knock-back of a hit: the charge throws her sideways off the lane (and a little along it), the breath out of its zone.
  function wolfKnock(source) {
    const b = wolfRun.fight;
    let x = 0, z = 0;
    if (source === "charge") {
      const L = b.lane, side = (pos.x - L.sx) * L.uz - (pos.z - L.sz) * L.ux >= 0 ? 1 : -1;
      x = L.uz * side * WOLF_KNOCK.speed + L.ux * WOLF_KNOCK.back; z = -L.ux * side * WOLF_KNOCK.speed + L.uz * WOLF_KNOCK.back;
    } else {
      const br = b.breath;
      let dx = pos.x - br.x, dz = pos.z - br.z, d = Math.hypot(dx, dz);
      if (d < 0.2) { dx = pos.x - b.wolf.x; dz = pos.z - b.wolf.z; d = Math.hypot(dx, dz) || 1; }
      x = (dx / d) * WOLF_KNOCK.speed; z = (dz / d) * WOLF_KNOCK.speed;
    }
    return { x, z, t: WOLF_KNOCK.time };
  }
  // The wolf is won over and has sat happily for WOLF_END s: fade to black -> the snow-outro scenes (Skip story skips them) -> the fight pieces are
  // gone, the wolf sits friendly at the lake side, the seals open -> the stage music again -> fade in -> she walks to the gate (it now works).
  async function endWolfFight() {
    const W = wolfRun;
    setState("paused");
    busy = true;
    hud.hideBossBar();
    let script = null;
    if (!devOpts.skipStory) { try { script = await loadStory("snow-outro", import.meta.env.BASE_URL); } catch (e) { script = null; } }
    const hasScript = !!script && (script.steps.length > 0 || script.errors.length > 0);
    wolfMusic.fadeOut(FADE_MS / 1000);
    bossMusicOn = false;
    await fader.fadeOut(FADE_MS);
    if (!stage || wolfRun !== W) { busy = false; return; }
    W.done = true;
    W.knock.t = 0;
    W.arena.finish({ friend: W.friend });
    applyCrystalWorld(); // no seals any more, the friendly wolf is solid
    if (hasScript) { try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); } }
    if (!stage || wolfRun !== W) { busy = false; return; }
    music.resume();
    takeShootPress();
    takeInteractPress();
    W.cam = null;
    snapCamera = true; // T131: the first play frame is the normal follow camera behind her at once (no glide from the fight camera's angle)
    setState("playing");
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
    if (statLog) statLog(`[wolf] end scenes done (${hasScript ? "played" : "none"}): the wolf sits at the lake side, the gate is open`);
  }

  // ---- T163: Magic Puppupping's Magic Show (rules: logic/puppuppingBoss.js T159; looks: actors/boss/puppuppingArena.js T162; the theatre: T161).
  // Same steps as the wolf (T128) and the bear (T70 / T71 / T79): stepping onto the round stage starts it -> the candy-castle-boss story (the first
  // fight of every stage load) -> the fight with the castle boss music -> all hearts lost: fade -> the theatre entrance (checkpoint 2), full hearts,
  // the show waits (stepping on the stage again = Act 1 round 1, no story) -> defeated: T166 (owner 2026-12-30: he stays a villain) the escape
  // scene (logic/puppuppingEscape.js: in the theatre he shakes off the strings, laughs, rises and zooms up through the ceiling; fade; outside
  // he pops out over the spire and flies away across the sky, a last twinkle) -> fade -> candy-castle-outro -> back to play: the stage empty
  // (a glowing star = the replay point), the cauldron clean, the balloon untied (saved: dessert.castleDone + riverClean). No friend, no talk.
  const PUPP_KNOCK = { speed: 5.5, hop: 4.0, time: 0.35 }; // the knock-back after a hit: m/s out of the red zone, the hop's speed up, seconds
  const PUPP_SOLID = 0.85; // m: a big puppet's solid circle (Act 3)
  const PUPP_AIM = { range: 20, cos: Math.cos(Math.PI / 4) }; // the shot lock in the theatre (the stage is 16 m across)
  const puppBarPt = { x: 0, y: 0, z: 0 };
  // the show is running (or just won, before the end scenes): fight camera, keep-in, hits, the bar
  function puppFighting() {
    if (!puppRun || puppRun.done) return false;
    const ph = puppRun.fight.phase;
    return ph === "act1" || ph === "act2" || ph === "act3" || ph === "pause" || ph === "defeated";
  }
  async function beginPuppFight() {
    const R = puppRun;
    R.starting = true;
    setState("paused");
    const jump = R.startAct > 1; // dev &act=2|3: straight in (no story)
    const wantStory = !R.storyDone && !devOpts.skipStory && !jump;
    R.storyDone = true;
    let script = null;
    if (wantStory) { try { script = await loadStory("candy-castle-boss", import.meta.env.BASE_URL); } catch (e) { script = null; } }
    const hasStory = !!script && (script.steps.length > 0 || script.errors.length > 0);
    bossMusicOn = true; // the castle boss track replaces the Dessert Town music (the story may have started it already: [music castle-boss])
    music.fadeOut();
    if (hasStory) {
      busy = true;
      await fader.fadeOut(FADE_MS);
      try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); }
    }
    if (!stage || puppRun !== R) { if (hasStory) busy = false; return; } // left the stage meanwhile
    castleMusic.start(); // no-op when the story already started it
    takeShootPress();
    setState("playing");
    R.arena.show(); // she appears (behind the black when a story played)
    R.cam = null;
    if (hasStory) {
      snapCamera = true;
      await nextFrames(2);
      await fader.fadeIn(FADE_MS);
      busy = false;
    }
    if (!stage || puppRun !== R) return;
    R.PB.setPuppIntro(R.fight, !devOpts.skipStory); // T165: a clue box before each act (dev Skip story: none, straight through as before)
    R.PB.startPuppBoss(R.fight, R.startAct);
    if (statLog) statLog(`[pupp] fight start (story ${hasStory ? "played" : "skipped"}, act ${R.startAct})`);
    R.startAct = 1; // (a restart is always Act 1)
    R.starting = false;
  }
  // The shot lock: her body while she is dizzy, else the moon / sour ball, else the figure (Act 1) or string (Act 3) she faces most closely.
  function pickPuppTarget(feet, facing) {
    const b = puppRun.fight, fx = Math.sin(facing), fz = Math.cos(facing);
    let best = null, bestCos = PUPP_AIM.cos;
    const consider = (t) => {
      if (!t || !t.alive) return;
      const dx = t.x - feet.x, dz = t.z - feet.z, d = Math.hypot(dx, dz);
      if (d > PUPP_AIM.range) return;
      const c = d > 1e-6 ? (dx * fx + dz * fz) / d : 1;
      if (c >= bestCos) { bestCos = c; best = t; }
    };
    consider(b.bodyTarget);
    if (best) return best;
    consider(b.ballTarget); consider(b.sourTarget);
    if (best) return best;
    for (const f of b.figures) consider(f.target);
    for (const pu of b.puppets) for (const st of pu.strings) consider(st.target);
    return best;
  }
  // A magic shot reached a Magic Show target (logic/puppuppingBoss.js damagePuppBoss); the rest (pops, giggles, dizzy) comes with the events.
  function puppShot(e) {
    const R = puppRun, r = R.PB.damagePuppBoss(R.fight, e);
    if (r === "dizzy") R.arena.flash("body");
    else if (r === "returned") sfx.crystal(1);
    else if (r === "bounced") { R.arena.flash("sour"); sfx.boing(); }
    else if (r === "cut") sfx.crystal((e.p | 0) + 1);
    else if (r === "hit") { if (e.kind === "body") R.arena.flash("body"); sfx.hit(); }
    if (statLog && r !== "ignored") statLog(`[pupp] shot ${e.kind}${e.kind === "figure" ? " " + e.i : e.kind === "puppet" ? ` ${e.p}/${e.string}` : ""}: ${r}`);
    return r;
  }
  // Once per frame: the rules (sub-stepped at <= 0.1 s), the events (hits, sounds), the balls' start at the drawn wand, the looks, the end timer.
  function updatePuppFight(dt, feet) {
    const R = puppRun, b = R.fight;
    if (!R.done && !R.lost && b.phase !== "idle") {
      if (b.phase === "act2") { R.arena.wandPoint(R.hand); R.PB.setPuppHand(b, R.hand); } else R.PB.setPuppHand(b, null); // the balls leave her wand's orb (T160 wandPoint)
      const n = Math.max(1, Math.ceil(dt / 0.1 - 1e-6));
      for (let k = 0; k < n && !R.done; k++) {
        for (const ev of R.PB.updatePuppBoss(b, dt / n, feet, P.radius)) {
          if (statLog && ev.type !== "swap") statLog(`[pupp] ${ev.type}${ev.act ? " act " + ev.act : ""}${ev.round ? " round " + ev.round : ""}${ev.source ? " " + ev.source : ""}${ev.kind ? " " + ev.kind : ""} t=${gameTime.toFixed(2)}`);
          if (ev.type === "hit") {
            const knock = puppKnock(ev.source);
            const r = damagePlayer();
            if (r === "hurt") { R.knock = knock; if (stage.world.groundedAt(pos)) ctrl.vy = PUPP_KNOCK.hop; }
            if (state !== "playing" || r === "depleted") return;
          }
          else if (ev.type === "split" || ev.type === "regroup") sfx.whoosh(); // (T164: regroup = the popped copies come back for a reshuffle)
          else if (ev.type === "reveal") sfx.crystal(3); // T164: her bow over the real one (follow round)
          else if (ev.type === "starWindup") sfx.crystal(0); // T164 section 6: a posing figure's wand glows (its red zone shows)
          else if (ev.type === "star") sfx.whoosh(); // (the star bolt flies)
          else if (ev.type === "starLand") sfx.puff();
          else if (ev.type === "swap") sfx.puff();
          else if (ev.type === "pose") sfx.crystal(2);
          else if (ev.type === "pop") sfx.poof();
          else if (ev.type === "giggle") sfx.boing(); // "Hihihi, wrong one!" (a soft round boing)
          else if (ev.type === "dizzy") sfx.crystalDone();
          else if (ev.type === "copiesVanish") sfx.puff();
          else if (ev.type === "throw") { if (ev.kind === "sour") sfx.squelch(); else sfx.whoosh(); }
          else if (ev.type === "bat") sfx.boing();
          else if (ev.type === "ballHitsHer") sfx.poof();
          else if (ev.type === "ballLand") sfx.puff();
          else if (ev.type === "sourLand") sfx.squelch();
          else if (ev.type === "stomp") { sfx.boing(); sfx.land(); }
          else if (ev.type === "puppetFreed") sfx.gem();
          else if (ev.type === "puppetSeated") sfx.checkpoint();
          else if (ev.type === "tangled") sfx.crystalDone();
          else if (ev.type === "actStart" && ev.act > 1) sfx.checkpoint();
          else if (ev.type === "actIntro") openPuppClue(ev.act); // T165: the act's clue box (the rules hold until it closes)
          else if (ev.type === "defeated" && !R.escape) { sfx.clear(); startPuppEscape(); } // T166: he escapes (no friend)
        }
      }
      R.zonesPrev = b.zones.map((z) => ({ source: z.source, x: z.x, z: z.z, r: z.r }));
    }
    if (R.escape) updatePuppEscape(dt); // T166
    R.arena.update(dt, b, feet);
  }
  // T165 (owner 2026-12-30): the clue box before each act: public/story/candy-castle-act<N>.txt (narrator lines, owner-editable) in the gold
  // dialog box over the live game (story.talk: the game view stays, tap / Enter / pad goes on). Meanwhile the rules hold (logic/puppuppingBoss.js
  // the clue hold: nothing moves, no attack can be in flight: the acts begin after it), Koy stands still and cannot shoot (talkIdx), the pause
  // menu stays shut, the music plays on. Closed (or a missing / empty script, or dev Skip story): closePuppIntro -> a 1.5 s lead-in -> the act.
  async function openPuppClue(act) {
    const R = puppRun;
    if (!R || R.clue) return;
    if (devOpts.skipStory) { R.PB.closePuppIntro(R.fight); return; }
    R.clue = act; talkIdx = 9000;
    gateUi(false);
    takeShootPress();
    if (statLog) statLog(`[pupp] clue box act ${act} open`);
    try {
      const script = await loadStory(`candy-castle-act${act}`, import.meta.env.BASE_URL);
      if (script && (script.steps.some((st) => st.type === "say") || script.errors.length)) await story.talk(script);
    } catch (e) { console.error("[Super Koy] clue box failed", e); }
    if (puppRun !== R) return; // (the stage changed meanwhile: its reset cleared talkIdx)
    R.clue = 0; talkIdx = -1;
    takeInteractPress(); takeShootPress();
    R.PB.closePuppIntro(R.fight);
    if (statLog) statLog(`[pupp] clue box act ${act} closed`);
  }
  // The knock-back of a hit: out of the red zone that hit her (its middle -> her), else away from Puppupping.
  function puppKnock(source) {
    const b = puppRun.fight, z = puppRun.zonesPrev.find((q) => q.source === source) || b.zones.find((q) => q.source === source);
    let dx = z ? pos.x - z.x : pos.x - b.her.x, dz = z ? pos.z - z.z : pos.z - b.her.z, d = Math.hypot(dx, dz);
    if (d < 0.2) { dx = pos.x - b.her.x; dz = pos.z - b.her.z; d = Math.hypot(dx, dz) || 1; }
    return { x: (dx / d) * PUPP_KNOCK.speed, z: (dz / d) * PUPP_KNOCK.speed, t: PUPP_KNOCK.time };
  }
  // All hearts lost in the show: the world stops, fade to black -> she is back at the theatre entrance (checkpoint 2) with full hearts, facing the
  // stage; the show waits (idle) -> fade in. Stepping onto the stage again starts Act 1 round 1 (no story: storyDone).
  async function puppAllLost() {
    const R = puppRun;
    if (R.lost) return;
    R.lost = true;
    busy = true;
    setState("paused");
    hud.hideBossBar();
    if (statLog) statLog("[pupp] all hearts lost: back to the theatre entrance, the show waits at Act 1");
    await fader.fadeOut(500);
    if (!stage || puppRun !== R) { busy = false; return; }
    R.PB.resetPuppBoss(R.fight);
    R.PB.setPuppHand(R.fight, null);
    R.knock.t = 0; R.cam = null; R.startAct = 1; R.zonesPrev = [];
    refill(health);
    hud.setHearts(health.hearts);
    const cpIdx = Math.min(1, stage.checkpoints.length - 1);
    checkpoint = Math.max(checkpoint, cpIdx);
    respawn(cpIdx);
    yaw = 0; player.rotation.y = 0; // facing the stage
    grantInvuln(health, gameTime);
    cam.fov = R.baseFov;
    R.arena.update(0, R.fight, pos); // (the fight pieces go: the show is idle)
    setState("playing");
    await nextFrames(2);
    R.lost = false;
    await fader.fadeIn(600);
    busy = false;
  }
  // ---- T166 (owner 2026-12-30): the escape scene, right after the "defeated" event. Koy's controls are locked (talkIdx: no stick, no jump, no
  // shots, no pause menu, no interact button; the touch buttons hide), the boss bar goes. Part 1 in the theatre: the fight camera eases to a view
  // of him (logic/puppuppingEscape.js escapeInsideAt), he shakes off the strings, laughs, rises and zooms up through the ceiling (a poof: the
  // cauldron turns pink, his magic is gone) -> fade -> part 2 outside: the castle's spire from the sky near it (escapeOutsideAt): he pops out
  // over its tip, laughs, flies away across the sky, a last twinkle -> endPuppFight (fade -> the outro). A tap / Enter / pad A or Y skips to the
  // end, never before ESCAPE.skipAfter s (canSkipEscape). Everything is on the game clock; it draws with the fight's meshes (0 shader compiles).
  function startPuppEscape() {
    const R = puppRun, b = R.fight, ES = R.ES;
    const camFrom = { position: { x: cam.position.x, y: cam.position.y, z: cam.position.z }, lookAt: { x: camLook.x, y: camLook.y, z: camLook.z }, fov: (cam.fov * 180) / Math.PI };
    const H = R.def.stage, L = castleRun ? castleRun.L : null;
    const ctx = {
      her: { x: b.her.x, z: b.her.z, heading: b.her.heading }, koy: { x: pos.x, z: pos.z }, groundY: R.def.groundY,
      ceiling: L ? L.hall.h : 13, bounds: PUPP_CAMERA.bounds || { x0: H.x - 15, x1: H.x + 15, z0: H.z - 21, z1: H.z + 8.6 }, from: camFrom,
    };
    R.escape = { part: "inside", t: 0, total: 0, ctx, top: L ? castleSpireTop(L) : { x: 0, y: 42, z: -5 }, view: null, skip: false };
    talkIdx = 9000; // Koy stands still, cannot shoot, the pause menu stays shut (the sign post pattern)
    ctrl.vx = ctrl.vz = 0; shootHeld = false;
    yaw = Math.atan2(b.her.x - pos.x, b.her.z - pos.z); player.rotation.y = yaw; // she looks at him
    gateUi(false);
    hud.hideBossBar();
    if (castleRun && !castleRun.hud) { hud.setStickOnly(true); castleRun.hud = true; }
    R.escape.view = ES.escapeInsideAt(0, ctx);
    R.arena.escape(R.escape.view);
    puppEscapeKeys(true);
    if (statLog) statLog(`[pupp] escape: he shakes off the strings (t=${gameTime.toFixed(2)})`);
  }
  // a tap / Enter / Space (and the pad, in the frame) may skip the scene after ESCAPE.skipAfter s
  let puppSkipKeys = null;
  function puppEscapeKeys(on) {
    if (puppSkipKeys) { window.removeEventListener("keydown", puppSkipKeys, true); window.removeEventListener("pointerdown", puppSkipKeys, true); puppSkipKeys = null; }
    if (!on) return;
    puppSkipKeys = (e) => { if (e.type === "pointerdown" || e.code === "Enter" || e.code === "Space" || e.code === "KeyE") skipPuppEscape(); };
    window.addEventListener("keydown", puppSkipKeys, true); window.addEventListener("pointerdown", puppSkipKeys, true);
  }
  function skipPuppEscape() {
    const E = puppRun && puppRun.escape;
    if (!E || E.skip || (E.part !== "inside" && E.part !== "outside") || !puppRun.ES.canSkipEscape(E.total)) return false;
    E.skip = true;
    if (statLog) statLog(`[pupp] escape skipped after ${E.total.toFixed(2)} s`);
    finishPuppEscape();
    return true;
  }
  function updatePuppEscape(dt) {
    const R = puppRun, E = R.escape, ES = R.ES;
    if (E.part === "toOutside" || E.part === "end") return; // (the fade runs; the last view stays)
    E.total += dt;
    const t0 = E.t; E.t += dt;
    const ctx = E.part === "inside" ? E.ctx : { top: E.top };
    E.view = E.part === "inside" ? ES.escapeInsideAt(E.t, ctx) : ES.escapeOutsideAt(E.t, ctx);
    R.arena.escape(E.view);
    for (const ev of ES.escapeEvents(E.part, t0, E.t, ctx)) {
      R.arena.escapeFx(ev);
      if (ev.type === "shake") { sfx.puff(); sfx.crystalDone(); }
      else if (ev.type === "giggle") sfx.boing(); // (his "Hihihi!", as in the fight)
      else if (ev.type === "rise") sfx.crystal(2);
      else if (ev.type === "zoom" || ev.type === "away") sfx.whoosh();
      else if (ev.type === "poof") { sfx.poof(); R.arena.setClean(true); } // he is gone: the cauldron turns sweet pink
      else if (ev.type === "pop") sfx.poof();
      else if (ev.type === "twinkle") { sfx.crystal(3); sfx.gem(); }
      if (statLog) statLog(`[pupp] escape ${E.part} ${ev.type} (t=${E.t.toFixed(2)})`);
    }
    if (!E.view.done) return;
    if (E.part === "inside") puppEscapeOutside();
    else finishPuppEscape();
  }
  async function puppEscapeOutside() {
    const R = puppRun, E = R.escape, ES = R.ES;
    E.part = "toOutside";
    await fader.fadeOut(ES.ESCAPE.fade * 1000);
    if (puppRun !== R || !R.escape || E.skip) return;
    E.part = "outside"; E.t = 0;
    E.view = ES.escapeOutsideAt(0, { top: E.top });
    R.arena.escape(E.view);
    snapCamera = true;
    await nextFrames(2);
    if (puppRun !== R || E.skip) return;
    await fader.fadeIn(ES.ESCAPE.fade * 1000);
  }
  function finishPuppEscape() {
    const R = puppRun, E = R.escape;
    if (!E || E.part === "end") return;
    E.part = "end";
    puppEscapeKeys(false);
    if (statLog) statLog(`[pupp] escape done (${E.total.toFixed(2)} s): he flew away`);
    endPuppFight();
  }
  // The escape's camera: the timeline's view (eased from the fight camera inside; fixed by the spire outside). Nothing dithers (the subject is
  // him, not Koy; outside the castle's walls stand between the camera and Koy).
  function updateEscapeCamera() {
    const R = puppRun, V = R.escape.view;
    if (!V) return;
    const C = V.camera, fov = (C.fov * Math.PI) / 180;
    cam.position.set(C.position.x, C.position.y, C.position.z);
    camLook.set(C.lookAt.x, C.lookAt.y, C.lookAt.z);
    cam.fov = fov;
    snapCamera = false;
    cam.setTarget(camLook);
    Object.assign(SEE_THROUGH, { cx: cam.position.x, cy: cam.position.y, cz: cam.position.z, mx: cam.position.x, my: cam.position.y, mz: cam.position.z, feetY: cam.position.y });
  }
  // After the escape: fade to black -> candy-castle-outro (Skip story skips it) -> behind the black: the stage empty (the fight pieces go, the
  // glowing star = the replay point), the cauldron clean, the ribbon off the balloon; saved: castleDone + riverClean -> Koy on the stage facing
  // the star, the controls back -> the Dessert Town music again -> fade in. She walks back to the balloon (the interact there flies her home).
  async function endPuppFight() {
    const R = puppRun;
    setState("paused");
    busy = true;
    hud.hideBossBar();
    let script = null;
    if (!devOpts.skipStory) { try { script = await loadStory("candy-castle-outro", import.meta.env.BASE_URL); } catch (e) { script = null; } }
    const hasScript = !!script && (script.steps.length > 0 || script.errors.length > 0);
    castleMusic.fadeOut(FADE_MS / 1000);
    bossMusicOn = false;
    await fader.fadeOut(FADE_MS);
    if (!stage || puppRun !== R) { busy = false; return; }
    R.done = true;
    R.knock.t = 0;
    R.escape = null;
    R.arena.finish(); // he flew away: the stage is empty
    R.arena.setClean(true);
    if (castleRun) { castleRun.look.setClean(true); castleRun.look.setRibbon(false); castleRun.look.setReplayMark(true); }
    if (castleRun && castleRun.hud) { hud.setStickOnly(false); castleRun.hud = false; }
    setCastleFlag(progress, "castleDone", true);
    setDessertRiverClean(progress, true);
    applyCastleWorld();
    const S = R.def.stage, g = R.def.groundY;
    respawnAt({ x: S.x, y: g, z: S.z - 4.5 }); // on the stage, the star ahead (not yet in its range)
    yaw = 0; player.rotation.y = 0;
    if (hasScript) { try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); } }
    if (!stage || puppRun !== R) { busy = false; return; }
    talkIdx = -1; // (the controls back)
    music.resume();
    takeShootPress();
    takeInteractPress();
    R.cam = null;
    cam.fov = R.baseFov;
    snapCamera = true;
    setState("playing");
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
    if (statLog) statLog(`[pupp] end scenes done (${hasScript ? "played" : "none"}): he flew away, the stage is empty (replay star), the cauldron is clean, the balloon is untied`);
  }
  // The fight camera (logic/camera.js stepPuppCamera): behind Koy, turning by itself toward the show (Act 1 every figure, Act 2 her + the ball's
  // ring, Act 3 her + the puppets on the stage, dizzy her), kept on the audience side; hand turning adds an offset that eases back; a narrower view.
  function updatePuppCamera(dt) {
    const R = puppRun, b = R.fight, pp = player.position, feet = { x: pp.x, y: pp.y - half, z: pp.z };
    const sdt = Math.max(dt, Math.min(0.25, frameDt));
    if (!R.cam) R.cam = wolfCameraInit(Math.atan2(camLook.x - cam.position.x, camLook.z - cam.position.z));
    const interest = [];
    if (b.step === "dizzy" || b.phase === "pause" || b.phase === "defeated") interest.push({ x: b.her.x, z: b.her.z, w: 1 });
    else if (b.phase === "act1") { for (const f of b.figures) if (f.active && f.shown && !f.popped) interest.push({ x: f.x, z: f.z, w: 1 }); }
    else if (b.phase === "act2") { interest.push({ x: b.her.x, z: b.her.z, w: 1 }); for (const z of b.zones) interest.push({ x: z.x, z: z.z, w: 0.5 }); }
    else if (b.phase === "act3") { interest.push({ x: b.her.x, z: b.her.z, w: 1 }); for (const pu of b.puppets) if (!pu.freed) interest.push({ x: pu.x, z: pu.z, w: 0.4 }); }
    if (!interest.length) interest.push({ x: b.def.home.x, z: b.def.home.z, w: 1 });
    const r = stepPuppCamera(R.cam, { player: feet, interest, turn: (camTurnIn * Math.PI) / 180 }, sdt, puppCameraSpec(b.phase));
    camTurnIn = 0;
    R.cam = r.state;
    const fov = (PUPP_CAMERA.fov * Math.PI) / 180;
    if (Math.abs(cam.fov - fov) > 1e-4) cam.fov += (fov - cam.fov) * Math.min(1, sdt * 3);
    if (snapCamera) { cam.position.set(r.position.x, r.position.y, r.position.z); camLook.set(r.lookAt.x, r.lookAt.y, r.lookAt.z); snapCamera = false; }
    else {
      const k = 1 - Math.exp(-config.camera.smoothing * dt);
      cam.position.set(cam.position.x + (r.position.x - cam.position.x) * k, cam.position.y + (r.position.y - cam.position.y) * k, cam.position.z + (r.position.z - cam.position.z) * k);
      camLook.set(camLook.x + (r.lookAt.x - camLook.x) * k, camLook.y + (r.lookAt.y - camLook.y) * k, camLook.z + (r.lookAt.z - camLook.z) * k);
    }
    cam.setTarget(camLook);
    Object.assign(SEE_THROUGH, { cx: cam.position.x, cy: cam.position.y, cz: cam.position.z, mx: pp.x, my: pp.y + 0.4, mz: pp.z, feetY: pp.y - half });
  }

  const bossBarFrac = () => { const b = bossBar(boss); return b ? b.frac : 0; };
  // T70: the screen position (CSS px) of a world point, or null when it is behind the camera or off screen.
  function toScreen(p) {
    barPoint.set(p.x, p.y, p.z);
    const w = engine.getRenderWidth(), h = engine.getRenderHeight();
    const s = Vector3.Project(barPoint, Matrix.IdentityReadOnly, scene.getTransformMatrix(), cam.viewport.toGlobal(w, h));
    if (s.z <= 0 || s.z >= 1 || s.x < 0 || s.x > w || s.y < 0 || s.y > h) return null;
    const k = canvas.clientWidth / w;
    return { x: s.x * k, y: s.y * k };
  }

  // T76: the bear is beaten and has bounced for 1.2 s: fade to black -> the forest-outro scenes (if any; Skip story skips them) ->
  // the arena is cleared for good (bear, fence, rocks, red discs, bar) -> the stage music resumes -> fade in -> back to play.
  // Mikoy walks to the gate, which now works (bossDone); the gate then goes straight to the clear screen.
  async function endBossFight() {
    setState("paused");
    busy = true;
    hud.hideBossBar();
    let script = null;
    if (!devOpts.skipStory) { try { script = await loadStory("forest-outro", import.meta.env.BASE_URL); } catch (e) { script = null; } }
    const hasScript = !!script && (script.steps.length > 0 || script.errors.length > 0);
    bossMusic.fadeOut(FADE_MS / 1000); // T78: the boss track ends with the fade to black
    bossMusicOn = false;
    await fader.fadeOut(FADE_MS);
    if (!stage || !boss) { busy = false; return; } // left the stage meanwhile
    arena.finish(); // behind the black: no big bear (the scenes turn it into a baby bear), no fence, no rocks
    if (hasScript) { try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); } }
    if (!stage || !boss) { busy = false; return; }
    music.resume(); // the stage music plays on while she walks to the gate
    takeShootPress();
    takeInteractPress();
    bossDone = true;
    snapCamera = true; // T131: the follow camera is locked on her at once after the end scenes (same rule as the wolf)
    setState("playing");
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
  }

  // T59: the outro scenes (if any) play before the stage-clear screen: fade to black -> scenes -> clear screen -> fade in.
  // T71/T76: fromBoss: the scenes were already played after the fight: fade to black, clear screen, fade in.
  async function showClear(id, found, total, fromBoss = false, soon = false) {
    const reveal = () => { sfx.clear(); clearScreen.show({ hasNext: !!nextStage(id) && !soon, gemsFound: found, gemsTotal: total, soon }); }; // T107: soon = the Snow Mountain coming-soon line
    busy = true;
    let script = null;
    if (!devOpts.skipStory && !fromBoss) { // T66 dev: Skip story
      try { script = await loadStory(`${id}-outro`, import.meta.env.BASE_URL); } catch (e) { script = null; }
    }
    const hasScript = !!script && (script.steps.length > 0 || script.errors.length > 0);
    if (!hasScript && !fromBoss) { reveal(); busy = false; return; }
    await fader.fadeOut(FADE_MS);
    if (hasScript) { try { await story.play(script); } catch (e) { console.error("[Super Koy] story failed", e); } }
    reveal();
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
  }

  // ---- T156: the balloon sky zone (stage kind "flight": public/stages/candy-sky.json; design team/plans/balloon-sky-zone.md 2) ----
  // The rules are logic/balloonFlight.js (T155: auto-forward, steering, the window, hits, hearts, gems, checkpoints, the glide to the dock); the
  // look world/sky/look.js; the camera logic/camera.js stepFlightCamera. Koy stands in the basket (the player node hangs under it). Touch: the
  // left joystick only (the other buttons hidden, pause stays); keys WASD / arrows; pad left stick + d-pad (balloonFlight.js flightInput).
  // A start from the beginning shows the instructions (the gold box, Ulangi / Lanjut), every start / restart the cloud 3-2-1. 0 hearts: a gentle
  // fade, back after the last checkpoint cloud with full hearts and "Ayo coba lagi, Super Koy!". The dock: the stage-clear menu with the
  // coming-soon line (gems found / total, no Next) -> back to Dessert Town; progress dessert.skyDone saved. No score, no timer on screen.
  const SKY_AGAIN = "Ayo coba lagi, Super Koy!";
  const SKY_SOON = "Istana Magic Puppupping segera hadir!";
  const SKY_STICK_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="20" fill="rgba(255,247,220,.16)" stroke="#ffe27a" stroke-width="3"/><circle cx="32" cy="32" r="9.5" fill="#fff6dc" stroke="#b9801c" stroke-width="2.5"/><path d="M32 2 L40 11 L24 11 Z M32 62 L40 53 L24 53 Z M2 32 L11 24 L11 40 Z M62 32 L53 24 L53 40 Z" fill="#ffd54a" stroke="#9a5b0a" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  async function startFlightStage(id, data, { startCp = -1, endZone = false, savedGems = null, savedGemTotal = 0, musicReady = null } = {}) {
    const [FL, BC, SKY] = await Promise.all([import("./logic/balloonFlight.js"), import("./logic/balloonCourse.js"), import("./world/sky/look.js")]);
    const course = BC.prepareCourse(data), L = data.look || {}, nCp = course.checkpoints.length;
    let theme = resolveTheme(data.theme || "dessert");
    theme = { ...theme, sky: Array.isArray(L.sky) && L.sky.length === 2 ? L.sky : theme.sky, ...(L.fog && L.fog.color ? { fog: L.fog.color, fogMode: "exp2", fogDensity: L.fog.density ?? 0.0055 } : {}), light: { ...theme.light, ...(L.light || {}) } };
    const look = SKY.buildSkyLook(scene, course, { low: graphics === "low" });
    const gemDefs = (data.gems || []).map((g) => ({ x: g.x, y: g.y, z: g.z }));
    stage = {
      id, name: data.name, kind: "flight", theme, returnTo: data.returnTo || null, course, look,
      checkpoints: [], gemDefs, rail: [[0, 0, 0], [0, 0, 1]], spawn: { x: 0, y: 0, z: 0 }, pieces: [], killY: -Infinity,
      update() {}, chunkCounts: () => null, decorCounts: () => null, tris: look.tris, dispose() { look.dispose(); },
    };
    renderInfo.setStage(stage);
    applyTheme(theme, scene);
    applyStageLight(scene, theme.light, L.naturalLight || null, nearShadows); // T143 light block (no real shadows here)
    nearShadows.setEnabled(false);
    cam.fov = (FLIGHT_CAMERA.fov * Math.PI) / 180; cam.minZ = FLIGHT_CAMERA.minZ; cam.maxZ = FLIGHT_CAMERA.maxZ;
    // where it starts: the beginning (cp -1), just after a checkpoint cloud (Continue / the dev jumps), or (dev End zone) 12 m before the glide
    let cp = startCp >= 0 && startCp < nCp ? startCp : -1;
    if (endZone) cp = nCp - 1;
    let collected = cp >= 0 ? FL.gemsBefore(course, cp) : [];
    if (savedGems && cp >= 0 && savedGemTotal === gemDefs.length) collected = savedGems; // T80: Continue restores exactly the saved gems
    const f = FL.createFlight(course, { cp, collected });
    if (endZone && course.end) { f.s = course.end.glideS - 12; f.u = 0; f.v = 0; }
    flight = { FL, BC, course, f, look, loop: createLoop({ fixedDt: 1 / 60 }), cam: null, phase: "ready", hurtT: 0, cheerT: 0, auto: null, hold: false, repeats: 0, introWanted: cp < 0 && !endZone && !devOpts.skipStory, lastHints: [] };
    applyOutfit();
    player.parent = look.koyAnchor; player.position.set(0, half, 0); player.rotation.set(0, 0, 0); // facing +s: her back to the camera
    player.setEnabled(true);
    mikoy.setState("idle");
    hud.setHearts(f.health.hearts);
    hud.setGems(f.gems.found, gemDefs.length);
    hud.show();
    hud.setStickOnly(true);
    Object.assign(shooter, createShooter()); gameTime = 0; // (T126: the clock and the shooter go back to 0 together)
    flightFrameLook(0); // the first frame's look and camera (snapped)
    const loading = stage;
    const warm = await warmShaders(scene, { shadows: nearShadows, samples: [] });
    if (new URLSearchParams(location.search).has("stats")) console.log(`[Super Koy] shaders warmed: ${warm.checks} checks in ${warm.ms} ms${warm.pending ? ` (${warm.pending} not ready)` : ""}`);
    if (stage !== loading) { busy = false; return; }
    if (musicReady) await Promise.race([musicReady, new Promise((r) => setTimeout(r, 8000))]);
    if (stage !== loading) { busy = false; return; }
    setState("playing");
    await nextFrames(3);
    logT("start: ready (flight)");
    fader.showLoading(false);
    music.play();
    await fader.fadeIn(FADE_MS);
    busy = false;
    if (stage !== loading || !flight) return;
    if (flight.introWanted) {
      flight.phase = "intro";
      let script = null;
      try { script = await loadStory("candy-sky-instructions", import.meta.env.BASE_URL); } catch (e) { script = null; }
      if (stage !== loading || !flight) return;
      if (script && script.steps.length) { const r = await story.instructions(script, { picture: SKY_STICK_SVG }); if (flight) flight.repeats = r.repeats; }
      if (stage !== loading || !flight) return;
    }
    beginFlightCountdown();
  }
  // The cloud 3-2-1 (the balloon waits: everything stands still, the obstacles run on the course clock); "Terbang!" = it flies.
  function beginFlightCountdown() {
    const F = flight;
    if (!F) return;
    if (state !== "playing") { F.phase = "wait"; return; }
    F.phase = "count";
    skyCount.run({ onTick: (n) => {
      if (flight !== F || F.phase !== "count") return;
      if (n > 0) sfx.button();
      else { sfx.whoosh(); if (F.FL.startFlight(F.f)) F.phase = "fly"; }
    } });
  }
  function flightToHub() {
    if (busy || !stage || !stage.returnTo) return;
    const r = stage.returnTo;
    clearScreen.hide();
    startStage(r.stage, { skipStory: true, spawn: r.spawn || null });
  }
  function flightEvent(e) {
    const F = flight, f = F.f;
    if (e.type === "gem") {
      const g = f.gems.defs[e.index];
      sfx.gem(); F.look.burst(g.s, g.u, g.v, 8, 4);
      hud.setGems(f.gems.found, f.gems.defs.length);
    } else if (e.type === "bump") {
      sfx.boing(); F.look.burst(e.at.s + 2, e.at.u - e.dir.u * 3, e.at.v - e.dir.v * 3, 12, 6);
      hud.setHearts(f.health.hearts);
      F.hurtT = 0.6;
      if (statLog) statLog(`[sky] bump ${e.obstacle} (${e.result}, hearts ${e.hearts})`);
    } else if (e.type === "edge") {
      sfx.puff(); F.look.burst(f.s + 3, f.u + (e.axis === "u" ? e.side * 4.5 : 0), f.v + (e.axis === "v" ? e.side * (e.side > 0 ? 7.5 : 6.5) : 0), 5, 3);
    } else if (e.type === "checkpoint") {
      const c = F.course.checkpoints[e.index];
      sfx.checkpoint();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; F.look.burst(c.s, (c.u || 0) + Math.cos(a) * c.r, (c.v || 0) + Math.sin(a) * c.r, 5, 5); }
      saveCheckpoint(progress, stage.id, e.index, f.gems.collected.map((on, i) => (on ? i : -1)).filter((i) => i >= 0), f.gems.defs.length); // T80: with the gems found so far
      F.cheerT = 1.4;
      if (statLog) statLog(`[sky] checkpoint ${e.index + 1}`);
    } else if (e.type === "lost") { flightLost(); }
    else if (e.type === "glide") { F.cheerT = 99; if (statLog) statLog("[sky] glide into the dock"); }
    else if (e.type === "done") { flightDone(); }
  }
  async function flightLost() {
    const F = flight;
    F.phase = "lost";
    if (statLog) statLog(`[sky] all hearts lost: back after checkpoint ${F.f.cp + 1}`);
    await new Promise((r) => setTimeout(r, 500));
    if (flight !== F) return;
    busy = true;
    await fader.fadeOut(FADE_MS);
    if (flight !== F) { busy = false; return; }
    F.FL.restartFlight(F.f);
    F.cam = null; F.hurtT = 0; F.cheerT = 0;
    hud.setHearts(F.f.health.hearts);
    flightFrameLook(0);
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
    if (flight !== F) return;
    showBanner(SKY_AGAIN);
    beginFlightCountdown();
  }
  async function flightDone() {
    const F = flight;
    F.phase = "end";
    await new Promise((r) => setTimeout(r, 900));
    if (flight !== F) return;
    busy = true;
    music.fadeOut(1.2);
    await fader.fadeOut(FADE_MS);
    if (flight !== F) { busy = false; return; }
    const found = F.f.gems.found, total = F.f.gems.defs.length;
    setSkyDone(progress, true);
    recordGems(progress, stage.id, found);
    clearCheckpoint(progress, stage.id);
    if (statLog) statLog(`[sky] at the dock: ${found} / ${total} gems, ${F.f.bumps} bumps`);
    if (castleFile) { // T161: the balloon glided in to the castle's dock: on into the castle stage (the screen is black already)
      if (statLog) statLog("[sky] -> the castle");
      setState("paused");
      busy = false;
      startStage(CASTLE_STAGE, { fromBlack: true, skipStory: true });
      return;
    }
    setState("clear");
    sfx.clear();
    clearScreen.show({ hasNext: false, gemsFound: found, gemsTotal: total, soon: SKY_SOON, back: "Back to Dessert Town" });
    await nextFrames(2);
    await fader.fadeIn(FADE_MS);
    busy = false;
  }
  // One frame of the flight: input -> the fixed steps -> the look, the camera, Koy, the balloon's blob shadow on the cloud sea.
  function flightFrame(dt) {
    const F = flight;
    const inp = readInput();
    takeShootPress(); takeInteractPress(); takeCamTurn(); // (no shot / jump / interact / camera turn in the sky)
    let pad = null;
    try { const g = navigator.getGamepads ? [...navigator.getGamepads()].find((x) => x && x.connected) : null; if (g) pad = { axes: [0, 0], buttons: g.buttons }; } catch (e) { pad = null; } // (the d-pad; readInput has the stick)
    let input = F.FL.flightInput({ stick: { x: inp.x, y: inp.y }, pad });
    if (F.auto) { F.auto.dt = 1 / 60; input = F.FL.autopilot(F.f, F.auto); }
    if (botInput) input = botInput(input);
    gameTime += dt;
    if (!F.hold && (F.f.phase === "flying" || F.f.phase === "glide")) {
      F.loop.frame(dt, input, (i, h) => {
        if (flight !== F || (F.f.phase !== "flying" && F.f.phase !== "glide")) return;
        if (F.auto) i = F.FL.autopilot(F.f, F.auto);
        for (const e of F.FL.stepFlight(F.f, i, h, { invincible: devOpts.invincible })) { flightEvent(e); if (flight !== F) return; }
      });
    }
    if (flight !== F) return;
    F.hurtT = Math.max(0, F.hurtT - dt); if (F.cheerT < 50) F.cheerT = Math.max(0, F.cheerT - dt);
    flightFrameLook(dt);
  }
  function flightFrameLook(dt) {
    const F = flight, f = F.f, pose = F.FL.flightPose(f);
    const guide = f.phase === "flying" ? F.FL.flightGuide(f) : null; // T156b: the flight-path guide + hazard triangles (T156: depth-hint rings)
    F.lastHints = guide ? guide.hazards.map((h) => ({ id: h.id, part: h.part, eta: +h.eta.toFixed(2), rate: +F.FL.blinkRate(h.eta).toFixed(2) })) : [];
    F.lastGuide = guide ? { len: +guide.len.toFixed(2), gems: guide.gems.slice(), hit: guide.hit } : null;
    // the camera (course frame -> world)
    const r = stepFlightCamera(F.cam || flightCameraInit(pose), { s: pose.s, u: pose.u, v: pose.v }, F.cam ? dt : 0, FLIGHT_CAMERA, f.phase === "glide" || f.phase === "done" ? 1 : 0);
    F.cam = r.state;
    const cp = F.BC.toWorld(F.course, r.position.s, r.position.u, r.position.v), cl = F.BC.toWorld(F.course, r.lookAt.s, r.lookAt.u, r.lookAt.v);
    cam.position.set(cp.x, cp.y, cp.z); camLook.set(cl.x, cl.y, cl.z); cam.setTarget(camLook);
    cam.computeWorldMatrix(true);
    // T156b follow-up (Commander-approved see-through): what she has already passed and that stands between the camera and the balloon
    // dithers away (the light plugin on every sky material: the segment camera -> SKY_SEE.behind m behind the balloon's centre, SKY_SEE.radius
    // round it; the balloon itself, the arches round the line and everything ahead of her stay)
    const st = F.BC.toWorld(F.course, pose.s - SKY_SEE.behind, pose.u, pose.v + pose.bob);
    Object.assign(SEE_THROUGH, { cx: cam.position.x, cy: cam.position.y, cz: cam.position.z, mx: st.x, my: st.y, mz: st.z, feetY: -1e6, radius: SKY_SEE.radius });
    F.look.update({ f, pose, T: f.s / F.course.speed, dt, camera: cam, collected: f.gems.collected, guide });
    F.look.setBalloonShown(!pose.blink || Math.floor(gameTime * 8) % 3 !== 0); // the soft blink after a bump (1.5 s, no damage)
    // the balloon's round shadow on the cloud sea
    const w = F.BC.toWorld(F.course, pose.s, pose.u, 0);
    shadow.setEnabled(true);
    shadow.position.set(w.x, F.look.floorTop + 0.25, w.z);
    shadow.scaling.setAll(8.2);
    shadowMat.alpha = 0.2;
    sparkles.update(dt);
    // Koy in the basket: cheering at a checkpoint and on the glide in, a little flinch at a bump, else idle
    mikoy.setState(F.hurtT > 0 ? "hurt" : F.cheerT > 0 ? "jump" : "idle");
    mikoy.update(dt, 0);
  }

  // T112: once per frame in a stage with wind: the streaks and the whoosh follow the strongest zone near Mikoy (a lee does not hide the
  // streaks, it only halves the whoosh); `windInfo` is for the ?stats debug read-out.
  function updateWind() {
    const t = gameTime, lk = windLook(windZones, pos, t), wp = windPush(windZones, pos, t);
    windInfo = { look: lk.look, push: Math.hypot(wp.x, wp.z), sheltered: wp.sheltered, zone: lk.zone, phase: lk.phase };
    if (windStreaks) windStreaks.setLook(lk.look, lk.dirX, lk.dirZ, t);
    sfx.wind(Math.max(lk.look * (wp.sheltered ? 0.5 : 1), wolfRun ? wolfRun.breathWind : 0)); // T128: the wolf's frost breath / charge whoosh
  }

  // T113: the crystal puzzles, once per frame: the show (chimes), the bridge / door growing (the collision world follows), the meshes.
  function updateCrystals(dt) {
    for (const p of crystalRun.puzzles) {
      const near = Math.hypot(pos.x - p.def.x, pos.z - p.def.z) < (p.def.nearR || CRYSTAL.nearR) && Math.abs(pos.y - p.def.y) < 10;
      for (const ev of stepPuzzle(p, dt, near)) sfx.crystal(ev.color);
    }
    applyCrystalWorld();
    crystalView.update(crystalRun, gameTime, pos);
  }
  // T114: the cave, once per frame: the light tint (fog, sky, sun) fades with the rail distance, the snowfall stops under the roof, the icicles
  // warn / drop / shatter (a shatter on top of her = -1 heart, like the bear's rocks) and their mesh follows.
  // The cave tint: fog, sky light, sun and rim from the daylight values (cs.base) towards a blue-violet at f (0..1). Colours and intensities only: no shader change.
  function applyCaveLight(cs, f) {
    cs.f = f;
    const B = cs.base, mix = (c, hex) => Color3.Lerp(c, Color3.FromHexString(hex), f);
    scene.fogColor = mix(B.fog, "#2A2764");
    if (B.mode === 2) scene.fogDensity = B.dens * (1 + 1.6 * f); // 2 = Scene.FOGMODE_EXP2
    if (B.sky) { B.sky.diffuse = mix(B.skyD, "#8F88F0"); B.sky.groundColor = mix(B.skyG, "#2E3487"); B.sky.intensity = B.skyI + (0.62 - B.skyI) * f; }
    if (B.sun) { B.sun.diffuse = mix(B.sunD, "#7A84F0"); B.sun.intensity = B.sunI * (1 - 0.55 * f); }
    if (B.rim) { B.rim.diffuse = mix(B.rimD, "#A692FF"); B.rim.intensity = B.rimI * (1 + 0.5 * f); }
  }
  function updateCave(dt) {
    const cs = caveState;
    if (cs) {
      const b = cs.box;
      let f = 0;
      if (pos.x > b.x0 && pos.x < b.x1 && pos.z > b.z0 && pos.z < b.z1) f = caveLight(closestOnRail(stage.rail, pos).t, cs.span);
      if (Math.abs(f - cs.f) > 0.003 || (f === 0 && cs.f !== 0) || (f === 1 && cs.f !== 1)) {
        if (!cs.base) { // the daylight values (after applyTheme), taken the first time
          const sky = scene.getLightByName("sky"), sun = scene.getLightByName("sun"), rim = scene.getLightByName("rim");
          cs.base = { fog: scene.fogColor.clone(), dens: scene.fogDensity, mode: scene.fogMode, sky, sun, rim, skyD: sky && sky.diffuse.clone(), skyG: sky && sky.groundColor.clone(), skyI: sky && sky.intensity, sunD: sun && sun.diffuse.clone(), sunI: sun && sun.intensity, rimD: rim && rim.diffuse.clone(), rimI: rim && rim.intensity };
        }
        applyCaveLight(cs, f);
        setSnowfallHidden(f > 0.4);
      }
    }
    if (!icicleRun) return;
    const feet = { x: pos.x, y: pos.y, z: pos.z };
    for (const ev of stepIcicles(icicleRun, dt, feet, P.radius, { invincible: devOpts.invincible })) {
      if (ev.type === "warn") { sfx.icicleShake(); continue; }
      const q = ev.icicle;
      sparkles.burst(q.x, q.y + 0.3, q.z, ev.early ? 10 : 16);
      sfx.icicleCrack();
      if (ev.hitPlayer) { damagePlayer(); if (state !== "playing") return; }
    }
    icicleView.update(icicleRun, gameTime, pos);
  }
  // T127 dev preview: the scripted bot plays the Ice Wolf trial (rules: logic/wolfBoss.js; visuals: actors/boss/wolfArena.js). It moves Mikha
  // itself (no physics), its shots hit the fight's targets at once (a star bolt flies for the look); hits cost nothing. freeze = the fight and the
  // bot stand still (the poses, the beam and the lane keep animating), for screenshots. drive = false leaves Mikha to the keyboard.
  function updateWolfDemo(dt) {
    const D = wolfDemo, b = D.fight, WB = D.WB, sdt = Math.min(dt, 0.1); // the fight steps at most 0.1 s (as wolfBoss.js cuts it), the bot with it
    if (b.phase === "idle") { D.startIn -= dt; if (D.startIn <= 0) { WB.startWolfBoss(b); D.arena.show(); } }
    for (let k = 0; k < (D.freeze ? 0 : Math.max(1, D.speed | 0)); k++) if (b.phase !== "idle") { // D.speed: whole extra steps per frame (shot tools)
      if (D.drive !== false) {
        const r = D.bot.step(sdt, pos);
        pos.x = r.feet.x; pos.z = r.feet.z; pos.y = b.def.groundY;
        player.position.set(pos.x, pos.y + half, pos.z);
        ctrl.vx = ctrl.vz = 0;
        if (r.face) { yaw = Math.atan2(r.face.x - pos.x, r.face.z - pos.z); player.rotation.y = yaw; }
        for (const tg of r.shots) {
          const fx = Math.sin(yaw), fz = Math.cos(yaw);
          bolts.fire({ x: pos.x + fx * 0.5, y: pos.y + half, z: pos.z + fz * 0.5 }, fx, fz, { x: tg.x, y: tg.y + 0.6, z: tg.z }, null);
          sfx.shot(); shootTime = 0.3;
          const res = WB.damageWolfBoss(b, tg);
          if (res === "hit") D.arena.flash("crystal"); else if (res === "bounce") D.arena.flash("body");
        }
      }
      for (const ev of WB.updateWolfBoss(b, sdt, pos, config.player.radius)) { D.events.push({ t: +gameTime.toFixed(2), type: ev.type, round: b.round }); if (D.events.length > 200) D.events.shift(); }
    }
    D.arena.update(D.still ? 0 : dt, b, pos); // still = everything stands still (the shot tools; freeze alone keeps the poses moving)
  }

  // T162 dev preview: the scripted bot plays Magic Puppupping's Magic Show (rules: logic/puppuppingBoss.js; visuals: actors/boss/puppuppingArena.js),
  // like the ?wolfdemo one: it moves Koy itself (no physics), its shots hit the fight's targets at once (a star bolt flies for the look); hits cost
  // nothing. freeze = the fight and the bot stand still; still = the visuals too (shot tools); speed = whole fight steps per frame; drive = false
  // leaves Koy to the keyboard.
  function updatePuppDemo(dt) {
    const D = puppDemo, b = D.fight, PB = D.PB, sdt = Math.min(dt, 0.1);
    if (b.phase === "idle") { D.startIn -= dt; if (D.startIn <= 0) { PB.startPuppBoss(b, D.act); D.arena.show(); } }
    for (let k = 0; k < (D.freeze ? 0 : Math.max(1, D.speed | 0)); k++) if (b.phase !== "idle") {
      if (D.drive !== false) {
        const r = D.bot.step(sdt, pos);
        pos.x = r.feet.x; pos.z = r.feet.z; pos.y = b.def.groundY;
        player.position.set(pos.x, pos.y + half, pos.z);
        ctrl.vx = ctrl.vz = 0;
        if (r.face) { yaw = Math.atan2(r.face.x - pos.x, r.face.z - pos.z); player.rotation.y = yaw; }
        for (const tg of r.shots) {
          const fx = Math.sin(yaw), fz = Math.cos(yaw);
          bolts.fire({ x: pos.x + fx * 0.5, y: pos.y + half, z: pos.z + fz * 0.5 }, fx, fz, { x: tg.x, y: tg.y + Math.min(1, (tg.height || 1) / 2), z: tg.z }, null);
          sfx.shot(); shootTime = 0.3;
          const res = PB.damagePuppBoss(b, tg);
          D.results.push(res); if (D.results.length > 200) D.results.shift();
          if (res === "bounced") D.arena.flash("sour"); else if (res === "dizzy" || (res === "hit" && tg.kind === "body")) D.arena.flash("body");
        }
      }
      for (const ev of PB.updatePuppBoss(b, sdt, pos, config.player.radius)) { D.events.push({ t: +gameTime.toFixed(2), type: ev.type, act: b.act, round: b.round }); if (D.events.length > 300) D.events.shift(); }
    }
    D.arena.update(D.still ? 0 : dt, b, pos);
  }

  // The walkable world = the stage pieces + the gate + the grown ice bridge segments + the doors still shut. Rebuilt only when that changes.
  // T128: + the Ice Wolf trial: the two lake seals while it runs, the standing pillars / the round's lamps (T130), the friendly wolf afterwards.
  // T139b: a lit seal's medallion sinks: the collision world with the lit medallions lower (rail stages; logic/seals.js sealWorldPieces)
  function applySealWorld() {
    if (!sealRun || !stage || stage.kind === "area" || stage.kind === "hub") return;
    stage.world = createWorld({ player: config.player, pieces: sealWorldPieces(stage.pieces, sealRun).concat(gatePieces(stage.goal)), movers: stage.moverDefs });
  }
  function applyCrystalWorld() {
    const sg = (crystalRun ? worldSignature(crystalRun) : "") + "|" + wolfWorldKey();
    if (sg === crystalSig) return;
    crystalSig = sg;
    stage.world = createWorld({ player: config.player, pieces: stage.pieces.concat(gatePieces(stage.goal), crystalRun ? worldPieces(crystalRun) : [], wolfWorldPieces()), movers: stage.moverDefs });
  }
  function wolfWorldKey() {
    if (!wolfRun) return "";
    const W = wolfRun;
    return W.done ? "done" : (wolfFighting() || W.starting ? "seal" : "open") + W.arena.colliderKey(W.fight);
  }
  function wolfWorldPieces() {
    if (!wolfRun) return [];
    const W = wolfRun, g = W.lake.y;
    if (W.done) return [{ type: "disc", x: W.friend.x, y: g + 1.5, z: W.friend.z, r: 1.3, h: 3, barrier: true, wolfFriend: true }];
    return (wolfFighting() || W.starting ? W.lake.seal : []).concat(W.arena.colliders(W.fight));
  }

  let fpsFrames = 0, fpsTime = 0; // auto-Low watch (T44), counted only while playing
  let frameDt = 0; // T128: this frame's dt (the wolf fight camera)
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.25);
    if (dt <= 0) return;
    frameDt = dt;
    // Gamepad Start = pause (A / B are jump / shoot while playing).
    const pressed = padEdges.poll();
    if (state === "playing" && talkIdx < 0 && !fishOn && !balloonAsk && !(castleRun && castleRun.asking) && pressed.includes(9)) pause();
    if (puppRun && puppRun.escape && (pressed.includes(0) || pressed.includes(3))) skipPuppEscape(); // T166: pad A / Y may skip the escape (after 1 s)
    if (state !== "playing" || !stage) { if (windZones) { sfx.wind(0); if (windStreaks) windStreaks.setLook(0, 1, 0, 0); } if (gateUiOn) gateUi(false); if (marksShown) { hud.setQuestMarks([]); marksShown = false; } return; } // paused / menus: the world stands still
    if (stage.kind === "flight") { flightFrame(dt); return; } // T156: the balloon sky zone runs its own frame
    loop.frame(dt, readInput(), physicsStep);
    { const turned = takeCamTurn(); if (stage.kind === "area" || stage.kind === "hub" || (wolfRun && wolfCamOn()) || (puppRun && puppFighting()) || (zoneCam && zoneCam.w > 0)) camTurnIn += turned; } // T82: rail stages drop it (T128: not the wolf fight camera; T139b: in a camera zone she may turn it)
    if (state !== "playing") return;
    stage.update(pos.x, pos.z); // stream stage chunks around Mikoy
    platforms.update(gameTime);
    if (drums) drums.update(gameTime); // T137
    if (sealView) sealView.update(sealRun, gameTime); // T139
    if (animals) animals.update(dt, pos.x, pos.z);
    updateCombat(dt);
    if (state !== "playing") return;
    if (wolfDemo) updateWolfDemo(dt); // T127
    if (puppDemo) updatePuppDemo(dt); // T162
    if (gateTimer > 0) { gateTimer -= dt; if (gateTimer <= 0) { gateTimer = 0; finishStage(!!boss || !!wolfRun); return; } } // T128: the snow outro already played after the trial
    else if (fishOn) updateFishing(dt); // T102: the minigame is open: no gate / talk button
    else if (takingOff()) { takeInteractPress(); gateUi(false); } // T157: no button while the balloon takes off
    else if (castleRun && (castleRun.seq || castleRun.asking)) { takeInteractPress(); gateUi(false); } // T161: nor while the castle door's keys fly / its balloon asks
    else if (!updateGate(dt) && !updateTalk() && !updateSign() && !updateFish() && !updateSledPad() && !updateSlideTop() && !updateBalloon() && !updateHubGate() && !updateCastleUse()) { takeInteractPress(); gateUi(false); } // T96: the gate first, then a villager (T102: then the fishing spot)
    if (stage.kind === "area") { updateWood(dt); playThanks(); } // T101; T126: a filled quest's thanks play at once
    if (stage.kind === "area") { // T100: the north gate swings open; T107: walking into the cave beyond it unlocks / enters Snow Mountain
      stepGateDoors(dt);
      if (gateOpenNow && !gateWalked && !busy && talkIdx < 0 && inCave(pos, stage.areaBounds)) { enterCave(); return; }
    }
    if (villagers) villagers.update(dt, { player: pos, talkIndex: talkIdx, pr: P.radius });
    if (stage.key) updateKey(); // T135
    if (castleRun) { updateCastle(dt); if (state !== "playing") return; } // T161
    updateQuestMarks(); // T105
    // Blink while invulnerable after a hit.
    player.setEnabled(!isInvulnerable(health, gameTime) || Math.floor(gameTime * 10) % 2 === 0);
    updateShadow(dt);
    updateCamera(Math.min(dt, 0.05));
    if (windZones) updateWind();
    if (crystalRun) updateCrystals(dt);
    if (caveState || icicleRun) { updateCave(dt); if (state !== "playing") return; } // T114
    {
      let fx = camLook.x - cam.position.x, fz = camLook.z - cam.position.z;
      const fl = Math.hypot(fx, fz) || 1;
      nearShadows.update(pos.x, pos.y, pos.z, fx / fl, fz / fl);
    }
    if (autoLow && graphics === "high") {
      fpsFrames++; fpsTime += dt;
      if (fpsTime >= 1) {
        if (autoLow.sample(fpsFrames / fpsTime)) { setGraphics("low", false); autoLow = null; }
        fpsFrames = 0; fpsTime = 0;
      }
    }
    animateMikoy(dt);
    if (hubRun) { // T133: the moving parts of the hub look: the lift cup and its cogs, the drum's jelly (breathing; squash at a launch)
      const L = hubRun.lift;
      stage.look.setCabin(liftHeight(L));
      stage.look.setCogs(L.cogs);
      hubRun.squashT += dt;
      stage.look.setJelly(drumSquash(hubRun.squashT) * drumBreath(gameTime));
    }
    if (wolfRun) { // T128: the arena is hidden far away; the small boss bar hangs over the wolf's head while the trial runs
      const W = wolfRun;
      W.arena.setVisible(Math.hypot(W.lake.x - pos.x, W.lake.z - pos.z) < 160);
      const a = wolfFighting() ? W.arena.barAnchor(wolfBarPt) : null, sp = a && toScreen({ x: a.x, y: a.y + 0.5, z: a.z });
      if (sp) hud.setBossBar(W.WB.wolfBar(W.fight), sp.x, sp.y); else hud.hideBossBar();
    }
    if (puppRun) { // T163: the small boss bar over Puppupping's head while the Magic Show runs
      const R = puppRun, b = R.fight, hide = b.phase === "act1" && b.step !== "dizzy"; // (Act 1: over the curtain's middle, never over the real one: no tell)
      const a = !puppFighting() || R.lost || R.escape ? null : hide ? Object.assign(puppBarPt, { x: R.def.home.x, y: R.def.groundY + 3.4, z: R.def.home.z }) : R.arena.barAnchor(puppBarPt), sp = a && toScreen({ x: a.x, y: a.y + (hide ? 0 : 0.55), z: a.z }); // (over her dizzy stars)
      if (sp) hud.setBossBar(R.PB.puppBar(R.fight), sp.x, sp.y); else hud.hideBossBar();
    }
    if (arena) { // T70: hide the arena while Mikoy is far away; the progress bar hangs over the fence, then the bear
      arena.setVisible(Math.hypot(boss.def.fence.x - pos.x, boss.def.fence.z - pos.z) < 150);
      const a = arena.barAnchor(boss), sp = a && toScreen(a);
      if (sp) hud.setBossBar(bossBarFrac(), sp.x, sp.y); else hud.hideBossBar();
    }
  });

  engine.runRenderLoop(() => {
    renderInfo.begin();
    scene.render();
    stats.frame();
    renderInfo.frame();
  });

  // ---- Start ----
  unloadStage();
  const query = new URLSearchParams(location.search);
  const direct = query.get("stage");
  const storyOnly = query.get("story"); // T59 dev option: play one script alone, then the title (&line=N starts at a line)
  if (direct) { // straight into the stage: no intro scenes. T66: &cp=<n> (1-based) or &cp=end starts at a checkpoint / the end zone
    const cp = query.get("cp") === "arena" ? "arena" : parseCpParam(query.get("cp")); // T127: &cp=arena = the last checkpoint (the boss arena's entrance)
    const wolfRound = Number(query.get("wolfround")) || 1; // T128 dev: &wolfround=3|4 starts the Ice Wolf trial at that round (no boss story)
    const castleCp = direct === CASTLE_STAGE && (query.get("cp") === "door" || query.get("cp") === "arena") ? query.get("cp") : null; // T161 dev: &cp=door / &cp=arena (the stage floor; a restart = checkpoint 2, the entrance)
    if (castleCp) startStage(direct, { fromBlack: true, checkpoint: castleCp === "arena" ? 1 : 0, castleSpot: castleCp, puppAct: Number(query.get("act")) || 1, castleReplay: castleCp === "arena" }); // (T163: &act=2|3 starts the Magic Show at that act)
    else if (cp === "arena") startStage(direct, { fromBlack: true, lastCp: true, rawId: direct === "snow", wolfRound });
    else startStage(direct, { fromBlack: true, checkpoint: typeof cp === "number" ? cp : -1, endZone: cp === "end", rawId: direct === "snow", spawn: query.get("spawn") }); // T133: &spawn=<name> in the hub
  }
  else if (storyOnly) {
    busy = true;
    playStory(storyOnly, Number(query.get("line")) || 0).then(async () => {
      toTitle();
      await title.ready();
      await fader.fadeIn(FADE_MS);
      busy = false;
    });
  } else bootTitle();
}

// T49: Mikoy's shadow on phones: head + ears, body / skirt and legs as one low-poly mesh (~130 triangles) that follows
// her root; drawn only into the shadow map (HIDDEN_LAYER), never by the camera.
function mikoyShadowProxy(scene, root) {
  const head = CreateSphere("mikoy-sh-head", { diameter: 0.38, segments: 3 }, scene);
  head.position.y = 0.93;
  const ears = CreateBox("mikoy-sh-ears", { width: 0.2, height: 0.24, depth: 0.05 }, scene);
  ears.position.y = 1.18;
  const body = CreateCylinder("mikoy-sh-body", { height: 0.46, diameterTop: 0.2, diameterBottom: 0.38, tessellation: 8 }, scene);
  body.position.y = 0.55;
  const legs = CreateCylinder("mikoy-sh-legs", { height: 0.34, diameter: 0.18, tessellation: 6 }, scene);
  legs.position.y = 0.17;
  const proxy = Mesh.MergeMeshes([head, ears, body, legs], true);
  proxy.name = "mikoy-shadow";
  const mat = new StandardMaterial("mikoy-shadow-mat", scene);
  mat.specularColor = Color3.Black();
  proxy.material = mat; // depth only (the shadow map needs a material to check)
  proxy.parent = root;
  proxy.layerMask = HIDDEN_LAYER;
  proxy.isPickable = false;
  return proxy;
}

// T62 dev option ?model=bear[&view=front|back|right|left|q45|q315|top|bottom]: the boss bear and Mikoy side by side on a plain
// light grey ground-less background, orthographic camera. The pair sits on a turntable that is rotated per view, so the
// camera and the lights stay the same for every view (like the 8-view reference sheet team/art/boss-bear-sheet.jpg).
// Loaded with a dynamic import: the bear is not in the normal game bundle path.
async function bearViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front";
  const { createBear } = await import("./actors/boss/bear.js");
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  scene.clearColor = new Color4(0.86, 0.86, 0.86, 1);
  buildLight(scene, config.world);
  const bear = createBear(scene, { pass: Number(q.get("pass")) || 5 });
  const bearPoseName = q.get("bearpose"); // T73: guard | windup | launch | sit (frozen pose, rock / dizzy stars)
  const mikoy = createMikoy(scene, { pose: "idle" });
  mikoy.update(1 / 60, 0);
  // Each figure turns in place on its own spot (so they stay side by side on screen in every view).
  const spot = (root, x) => { const n = new TransformNode("spot", scene); n.position.set(x, 1.75, 0); root.parent = n; root.position.set(0, -1.75, 0); return n; };
  const bearSpot = spot(bear.root, -0.78), mikoySpot = spot(mikoy.root, 2.22);
  const PI = Math.PI;
  const rot = { front: [0, 0], back: [0, PI], right: [0, -PI / 2], left: [0, PI / 2], q45: [0, PI / 4], q315: [0, -PI / 4], top: [PI / 2, 0], bottom: [-PI / 2, 0] }[view] || [0, 0];
  bearSpot.rotation.x = rot[0];
  bearSpot.rotation.y = rot[1];
  mikoySpot.rotation.y = rot[1]; // Mikoy only turns with the yaw views (she stays upright for top / bottom)
  if (bearPoseName) await poseBearForViewer(bear, bearPoseName, -1.75);
  const camY = bearPoseName ? 2.0 : 1.75; // T73: a little higher for the poses (the windup rock is over the head)
  const cam = new UniversalCamera("cam", new Vector3(0, camY, 20), scene);
  cam.setTarget(new Vector3(0, camY, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.minZ = 0.1;
  cam.maxZ = 60;
  const halfH = bearPoseName ? 2.8 : 2.55;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  window.skaBear = { tris: bear.tris, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T149 dev option ?model=enemy[&kind=gummy|cupcake|candycorn|mushroom|...][&view=front|q45|side|back|top|sheet]: one walker look alone
// (actors/enemies/models.js buildKind, the enemy material's numbers, feet / leaf placed as in play) on a plain light background, orthographic.
// view=sheet: the three dessert looks (rows gummy, cupcake, candycorn) in front, q45, side, back and top views (team/art/dessert-enemies-sheet.jpg).
// window.skaEnemy = { tris: { kind: n }, ready }.
async function enemyViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front", kindQ = q.get("kind") || "gummy";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  const { VertexData } = await import("@babylonjs/core/Meshes/mesh.vertexData");
  const { buildKind, triangleCount, DESSERT_LOOKS } = await import("./actors/enemies/models.js");
  const { LOOK } = await import("./actors/enemies/index.js");
  scene.clearColor = new Color4(0.93, 0.91, 0.94, 1);
  buildLight(scene, config.world);
  const theme = resolveTheme("dessert");
  applyTheme(theme, scene);
  const mat = new StandardMaterial("viewer-enemy", scene); // the numbers of actors/enemies/index.js enemy-mat
  mat.diffuseColor = Color3.White(); mat.emissiveColor = new Color3(0.72, 0.72, 0.72); mat.specularColor = Color3.Black();
  const mesh = (name, g, parent) => { const me = new Mesh(name, scene), vd = new VertexData(); vd.positions = g.p; vd.normals = g.n; vd.colors = g.c; vd.indices = Array.from({ length: g.p.length / 3 }, (_, i) => i); vd.applyToMesh(me); me.material = mat; me.parent = parent; return me; };
  const PI = Math.PI;
  const V = { front: [0, 0.08], q45: [-PI / 4, 0.42], side: [-PI / 2, 0.08], back: [PI, 0.08], top: [0, PI / 2] }; // [turn about y, camera tilt]
  const kinds = view === "sheet" ? DESSERT_LOOKS : [kindQ];
  const views = view === "sheet" ? ["front", "q45", "side", "back", "top"] : [V[view] ? view : "front"];
  const tris = {};
  kinds.forEach((kind, row) => {
    const k = buildKind(kind, theme), look = LOOK[kind] || LOOK.mushroom;
    tris[kind] = triangleCount(kind, theme);
    views.forEach((v, col) => {
      const tilt = new TransformNode(`enemy-tilt-${kind}-${v}`, scene);
      tilt.position.set(((views.length - 1) / 2 - col) * 1.75, ((kinds.length - 1) / 2 - row) * 1.8, 0); // +x shows on the left (camera on +z)
      tilt.rotation.x = V[v][1];
      const spin = new TransformNode(`enemy-spin-${kind}-${v}`, scene);
      spin.parent = tilt; spin.position.y = -0.6; spin.rotation.y = V[v][0];
      mesh("v-body", k.body, spin);
      if (k.feet) for (const side of [-1, 1]) mesh("v-foot", k.feet, spin).position.set(side * look.feetX, 0.07, look.feetZ);
      if (k.leaf) mesh("v-leaf", k.leaf, spin).position.y = look.leafY ?? 0.66;
    });
  });
  const cam = new UniversalCamera("cam", new Vector3(0, 0, 30), scene);
  cam.setTarget(new Vector3(0, 0, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA; cam.minZ = 0.1; cam.maxZ = 80;
  const halfH = view === "sheet" ? 2.85 : 0.9;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  window.skaEnemy = { tris, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T150 dev option ?model=resident&type=baker|guard|messenger|elder|child[&view=sheet|front|right|back|left|prop|lineup|lit][&pose=idle|walk|talk][&t=]
// [&variant=<n>][&pass=1..4][&props=hand|apart][&fit=sheet]: the prompt's QA stage (team/art/dessert-npc-prompt.md Pass 4): off-white #F7F3EC, faint metric
// lines at 0.0 / 0.5 / 1.0 / 1.5 m, orthographic. view=sheet (default; best at 1344 x 756): FRONT / RIGHT / BACK / LEFT + the PROP column laid
// out like the owner's sheet team/art/dessert-npc-<type>-sheet.jpg (its ground row and pixels per metre: the model at its true height);
// lineup: the five at the same scale with Mikoy; lit: the five in the Dessert Town natural light (candy.json) on a wafer-coloured floor.
// The A-pose views show the props apart (PROP column, like the sheets); the single / lineup views show them in the hands (&props= overrides).
// The console logs each pass's per-part triangles, total, height and bounds. window.skaResident = { type, tris, parts, audit, passes, warm, ready }.
async function residentViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "sheet", type = q.get("type") || "baker", pass = Number(q.get("pass")) || 4, variant = Number(q.get("variant")) || 0;
  const poseName = q.get("pose") || "idle", t = Number(q.get("t")) || (poseName === "walk" ? 0.9 : poseName === "talk" ? 0.6 : 0);
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  const { buildResident, buildPropMesh } = await import("./world/dessert/residents.js");
  const { RESIDENT_TYPES, PART_BUDGET, RESIDENT_PROPS, residentGeometry, auditCharacter } = await import("./world/dessert/residentGeo.js");
  const lit = view === "lit", lineup = view === "lineup" || lit, sheet = view === "sheet";
  scene.clearColor = lit ? new Color4(0.98, 0.84, 0.86, 1) : Color4.FromHexString("#F7F3ECFF");
  buildLight(scene, config.world);
  let theme = resolveTheme("dessert");
  if (lit) { // the hub's light block and natural light (the same calls a stage load makes)
    const data = await (await fetch("stages/candy.json")).json();
    if (data.light) theme = { ...theme, light: { ...theme.light, ...data.light } };
    applyTheme(theme, scene);
    applyStageLight(scene, theme.light, data.naturalLight || null, null);
  } else { // the QA stage: the dessert theme with a neutral sky / ground light (no warm ground tint on the white beards and icing)
    applyTheme(theme, scene);
    const sky = scene.getLightByName("sky");
    if (sky) { sky.diffuse = new Color3(1, 0.99, 0.97); sky.groundColor = new Color3(0.72, 0.71, 0.7); }
  }
  scene.fogEnabled = false;
  // the owner's sheet layout: ground row, pixels per metre, the FRONT / RIGHT / BACK / LEFT column centres and the props' [column, sheet y (m), turn]
  const L = {
    baker: { g: 627, pxm: 328.7, cols: [245, 489, 761, 1032], props: [[1222, 0.68, [0, 0, 0]]] },
    guard: { g: 636, pxm: 330, cols: [228, 470, 729, 998], props: [[1148, 0, [0, 0, 0]], [1238, 0.36, [0, 0, 0]]] },
    messenger: { g: 630, pxm: 331, cols: [212, 477, 748, 1014], props: [[1212, 0.66, [0, 0, -0.45]]] },
    elder: { g: 638, pxm: 340, cols: [214, 462, 721, 982], props: [[1207, 0, [0, 0, 0]]] },
    child: { g: 639, pxm: 355, cols: [211, 454, 709, 967], props: [[1189, 0.16, [0, 0, 0]]] },
  }[type] || null;
  const PI = Math.PI, YAW = { front: 0, right: -PI / 2, back: PI, left: PI / 2 };
  const lineMat = new StandardMaterial("viewer-lines", scene);
  lineMat.disableLighting = true; lineMat.emissiveColor = new Color3(0.8, 0.79, 0.77); lineMat.specularColor = Color3.Black();
  const made = [], g0 = residentGeometry(type, { variant, pass, props: "apart" });
  let cam, halfH, camX = 0, camY = 0;
  const labels = document.createElement("div");
  labels.style.cssText = "position:fixed;inset:0;pointer-events:none;font:600 15px/1 system-ui,sans-serif;color:#2a2622;z-index:5";
  document.body.appendChild(labels);
  const label = (txt, x, y, o = "") => { const d = document.createElement("div"); d.textContent = txt; d.style.cssText = `position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);white-space:nowrap;${o}`; labels.appendChild(d); };
  if (sheet || YAW[view] !== undefined || view === "prop") {
    const pxm = L.pxm, H0 = 756;
    halfH = H0 / 2 / pxm; camY = (L.g - H0 / 2) / pxm;
    const wx = (px) => -(px - 672) / pxm; // screen right = -x (the camera looks down -z)
    const cols = sheet ? ["front", "right", "back", "left"].map((v, i) => [v, L.cols[i]]) : YAW[view] !== undefined ? [[view, 672]] : [];
    const propsMode = q.get("props") || "apart";
    for (const [v, px] of cols) {
      const r = buildResident(scene, type, { variant, pass, props: propsMode, name: `resident-${v}` });
      r.root.position.x = wx(px); r.root.rotation.y = YAW[v];
      if (q.get("fit") === "sheet") r.root.scaling.setAll(1 / r.geo.scale); // &fit=sheet: at the drawing's size (its overshoot), to compare outlines
      r.pose(poseName, t); made.push(r);
    }
    if (sheet || view === "prop") L.props.forEach(([px, y, rot], k) => {
      if (k >= g0.propMeshes.length) return;
      const node = new TransformNode(`prop-${k}`, scene);
      node.position.set(wx(sheet ? px : 672 + (k - (L.props.length - 1) / 2) * 110), y, 0); node.rotation.set(rot[0], rot[1], rot[2]);
      buildPropMesh(scene, g0, k, { parent: node });
      if (q.get("fit") === "sheet") { node.scaling.setAll(1 / g0.scale); node.position.y /= g0.scale; }
    });
    for (const y of [0, 0.5, 1.0, 1.5]) {
      const b = CreateBox(`metric-${y}`, { width: 2 * halfH * 16 / 9 + 1, height: 1.6 / pxm, depth: 0.001 }, scene);
      b.position.set(0, y, -3); b.material = lineMat; b.isPickable = false;
    }
    window.__residentLabels = () => { // DOM labels in screen pixels (the canvas is the window)
      labels.textContent = "";
      const sy = (y) => (window.innerHeight / 2) - (y - camY) * (window.innerHeight / (2 * halfH)), sx = (px) => window.innerWidth / 2 + (px - 672) * (window.innerHeight / H0);
      for (const y of [0, 0.5, 1.0, 1.5]) label(`${y.toFixed(1)}M`, sx(48), sy(y) - 10, "font-size:13px;font-weight:500");
      if (sheet) {
        ["FRONT", "RIGHT", "BACK", "LEFT"].forEach((n, i) => label(n, sx(L.cols[i]), sy(0) + 30));
        label(L.props.length > 1 ? "PROPS" : "PROP", sx(L.props.reduce((a, p) => a + p[0], 0) / L.props.length), sy(0) + 30);
        label(`${({ baker: "GINGERBREAD BAKER", guard: "MARSHMALLOW GUARD", messenger: "FROSTING MESSENGER", elder: "WAFER ELDER", child: "MACARON CHILD" })[type]} - ${made[0].height.toFixed(2)}M | 3D QA (T150, ${made[0].tris} TRIS)`, sx(672), 52, "font-size:30px;font-weight:800");
      }
    };
  } else { // lineup / lit: the five at the same scale (+ Mikoy for scale), props in the hands
    const tilt = new TransformNode("res-tilt", scene); tilt.position.y = 0.75; tilt.rotation.x = lit ? 0.22 : 0.03;
    const spin = new TransformNode("res-spin", scene); spin.parent = tilt; spin.position.y = -0.75; spin.rotation.y = lit ? -0.45 : 0;
    RESIDENT_TYPES.forEach((ty, i) => {
      const r = buildResident(scene, ty, { variant: ty === type ? variant : 0, pass, props: q.get("props") || "hand", parent: spin, name: `resident-${ty}` });
      r.root.position.x = 1.4 - i * 0.75; r.pose(poseName, t); made.push(r);
    });
    const mikoy = createMikoy(scene, { pose: "idle" }); mikoy.update(1 / 60, 0); mikoy.root.parent = spin; mikoy.root.position.x = 2.2; // Mikoy (1.2 m) at the left end, for scale
    if (lit) {
      const floorMat = new StandardMaterial("viewer-floor", scene); floorMat.diffuseColor = Color3.FromHexString("#F0D6A8"); floorMat.specularColor = Color3.Black(); floorMat.emissiveColor = new Color3(0.32, 0.3, 0.28);
      const floor = CreateDisc("viewer-floor", { radius: 6, tessellation: 40 }, scene); floor.rotation.x = PI / 2; floor.parent = spin; floor.material = floorMat;
    }
    halfH = 1.28; camY = 0.74; camX = 0.27;
  }
  cam = new UniversalCamera("cam", new Vector3(camX, camY, 30), scene);
  cam.setTarget(new Vector3(camX, camY, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA; cam.minZ = 0.1; cam.maxZ = 80;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; if (window.__residentLabels) window.__residentLabels(); };
  fit();
  window.addEventListener("resize", fit);
  // the prompt's structured log: every pass's per-part triangles, total, height and bounds, and the final audit
  const passes = [1, 2, 3, 4].map((p) => { const g = residentGeometry(type, { variant, pass: p }); return { pass: p, tris: g.tris, parts: g.parts, height: +g.height.toFixed(4), bounds: g.bounds }; });
  const fin = residentGeometry(type, { variant }), audit = auditCharacter(fin);
  for (const p of passes) console.log(`[T150 ${type}] pass ${p.pass}: ${p.tris} tris, height ${p.height} m, bounds min ${p.bounds.min.map((v) => v.toFixed(3))} max ${p.bounds.max.map((v) => v.toFixed(3))}, parts ${JSON.stringify(p.parts)}`);
  console.log(`[T150 ${type}] budget ${JSON.stringify(PART_BUDGET[type])} audit ${JSON.stringify(audit)}`);
  const warm = await warmShaders(scene, {});
  window.skaResident = { type, tris: fin.tris, parts: fin.parts, audit, passes, props: RESIDENT_PROPS[type].map(([i]) => i), draws: made.length, warm, linksAfterWarm: (window.__links || []).length, ready: true };
  window.skaResidentDebug = { made }; // the shot tools pose them (bones only: no new shader)
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T158 dev option ?model=puppupping[&view=sheet|front|q45|right|q135|back|q225|left|q315|prop|pivot|lit][&pass=1|2][&props=hand|apart|none]
// [&mikoy=1][&pivots=1][&fit=sheet]: Magic Puppupping on the prompt's QA stage (team/tasks/T158-owner-spec.md Pass 4): off-white #F7F3EC,
// metric lines at 0.0 / 1.0 / 2.0 / 2.5 m (+ a faint 2.15 m line), orthographic. view=sheet (default; best at 1344 x 756): the 8 views + the
// PROP: CRESCENT MOON WAND callout laid out like the owner's sheet team/art/puppupping-ref.jpg (its ground rows and 96.5 px per metre: she is
// at her true 2.15 m; the callout is enlarged to the sheet's size, x3.77). Single views show the wand standing beside her (props=apart),
// &props=hand puts it in her right hand. prop: the wand alone at true size. pivot: front / 3-4 / right with a head tilt, the right arm raised
// with the wand and a bun wobble (the rig check; &pivots=1 poses any view the same way). lit: the Dessert Town hub light (candy.json) on a
// wafer floor with Mikoy. &mikoy=1: Mikoy (1.2 m) beside her. &fit=sheet: at the drawing's size (its overshoot: 2.49 m), to compare outlines.
// The console logs each pass's per-part triangles, total, height and bounds + the audit. window.skaPuppupping = { tris, parts, audit, passes, warm, ready }.
// T160 poses (puppuppingPose.js; the wand in her hand): &pose=<state | laugh | bat>[&t=<s>][&time=<s>][&base=<state>] freezes a pose (a one-shot over
// &base, default idle / float for bat; t = seconds into the state or the one-shot, time = the free-running clock, default t); &anim=1 plays the
// poser live through every state and one-shot in turn; view=poses: the contact sheet of every pose (front and 3/4, labelled; floating poses
// lifted 0.3 m); view=strip&pose=<throw | bat | laugh | dizzy | ...>: six frames of it in a row (3/4); &copies=4: 4 of her side by side in the
// same pose (the Act 1 look). window.skaPuppupping also gets { materials, copies } (the two shared materials however many copies).
async function puppuppingViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "sheet", pass = Number(q.get("pass")) || 4, fitSheet = q.get("fit") === "sheet";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  const { createPuppupping, buildWandMesh } = await import("./actors/boss/puppupping.js");
  const { puppuppingGeometry, auditCharacter, PART_BUDGET } = await import("./actors/boss/puppuppingGeo.js");
  const PP = await import("./actors/boss/puppuppingPose.js");
  const lit = view === "lit", sheet = view === "sheet" && !(Number(q.get("copies")) > 1), pivotView = view === "pivot", posesView = view === "poses", stripView = view === "strip";
  // T160: the pose of the query (&pose / &t / &time / &base), or of a { pose, t, time, base } spec
  const poseSpec = (o) => {
    const name = o.pose, t = Number(o.t ?? 1), time = Number(o.time ?? t);
    if (PP.ANIMS.includes(name)) return { state: o.base || (name === "bat" ? "float" : "idle"), t: 2, time, anim: name, animT: t };
    return { state: name, t, time };
  };
  const qPose = q.get("pose"), live = q.get("anim") === "1", copies = Math.max(1, Math.min(8, Number(q.get("copies")) || 1));
  const qSpec = qPose ? poseSpec({ pose: qPose, t: q.get("t") ?? (qPose === "throw" ? PUPP_RELEASE : 1), time: q.get("time") ?? undefined, base: q.get("base") }) : null;
  scene.clearColor = lit ? new Color4(0.98, 0.84, 0.86, 1) : Color4.FromHexString("#F7F3ECFF");
  buildLight(scene, config.world);
  let theme = resolveTheme("dessert");
  if (lit) {
    const data = await (await fetch("stages/candy.json")).json();
    if (data.light) theme = { ...theme, light: { ...theme.light, ...data.light } };
    applyTheme(theme, scene);
    applyStageLight(scene, theme.light, data.naturalLight || null, null);
  } else { // the QA stage: a neutral sky / ground light
    applyTheme(theme, scene);
    const sky = scene.getLightByName("sky");
    if (sky) { sky.diffuse = new Color3(1, 0.99, 0.97); sky.groundColor = new Color3(0.72, 0.71, 0.7); }
  }
  scene.fogEnabled = false;
  const PI = Math.PI, pxm = 96.5, H0 = 756;
  const YAW = { front: 0, q45: -PI / 4, right: -PI / 2, q135: -3 * PI / 4, back: PI, q225: 3 * PI / 4, left: PI / 2, q315: PI / 4 };
  const NAME = { front: "FRONT (0°)", q45: "FRONT-RIGHT (45°)", right: "RIGHT (90°)", q135: "BACK-RIGHT (135°)", back: "BACK (180°)", q225: "BACK-LEFT (225°)", left: "LEFT (270°)", q315: "FRONT-LEFT (315°)" };
  // the owner's sheet: [view, column centre px, ground row px]
  const COLS = [["front", 214, 350], ["q45", 475, 350], ["right", 705, 350], ["q135", 943, 350], ["back", 214, 651], ["q225", 466, 651], ["left", 704, 651], ["q315", 936, 651]];
  const WAND_COL = { x: 1205, bottom: 648, top: 175 };
  const lineMat = new StandardMaterial("viewer-lines", scene);
  lineMat.disableLighting = true; lineMat.emissiveColor = new Color3(0.8, 0.79, 0.77); lineMat.specularColor = Color3.Black();
  const faintMat = new StandardMaterial("viewer-lines-faint", scene);
  faintMat.disableLighting = true; faintMat.emissiveColor = new Color3(0.88, 0.87, 0.85); faintMat.specularColor = Color3.Black();
  const labels = document.createElement("div");
  labels.style.cssText = "position:fixed;inset:0;pointer-events:none;font:600 15px/1 system-ui,sans-serif;color:#2a2622;z-index:5";
  document.body.appendChild(labels);
  const label = (txt, x, y, o = "") => { const d = document.createElement("div"); d.textContent = txt; d.style.cssText = `position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);white-space:nowrap;${o}`; labels.appendChild(d); };
  const made = [];
  const g0 = puppuppingGeometry({ pass, props: "none" });
  const k = fitSheet ? 1 / g0.scale : 1;
  const metric = (y0, width, list = [0, 1, 2, 2.5]) => {
    for (const y of list) { const b = CreateBox(`metric-${y0}-${y}`, { width, height: 1.6 / pxm, depth: 0.001 }, scene); b.position.set(0, y0 + y, -3); b.material = lineMat; b.isPickable = false; }
    const f = CreateBox(`metric-${y0}-215`, { width, height: 1.2 / pxm, depth: 0.001 }, scene); f.position.set(0, y0 + 2.15, -3.01); f.material = faintMat; f.isPickable = false; // (&fit=sheet: the lines are the drawing's grid)
  };
  const pose = (r) => { // the rig check: head tilt, the right arm raised holding the wand up (the grip turned back upright), a bun wobble, a little torso sway
    r.setPivot("head_pivot", [0.08, 0, 0.22]); r.setPivot("arm_R_pivot", [-0.25, 0, 1.05]); r.setPivot("prop_crescent_wand_root", [0, 0, -0.85]);
    r.setPivot("bun_R_pivot", [0.18, 0, -0.22]); r.setPivot("bun_L_pivot", [-0.12, 0, 0.18]); r.setPivot("torso_pivot", [0, 0, -0.05]); r.setPivot("arm_L_pivot", [0, 0, 0.25]);
  };
  const addOne = (v, x, y, propsMode, withMikoy) => {
    const holder = new TransformNode(`pup-${v}`, scene); holder.position.set(x, y, 0); holder.rotation.y = YAW[v] ?? 0; holder.scaling.setAll(k);
    const r = createPuppupping(scene, { parent: holder, pass, props: propsMode, name: made.length ? `boss_magic_puppupping_root-${made.length}` : null });
    if (pivotView || q.get("pivots") === "1") pose(r);
    if (qSpec) r.applyPose(PP.puppuppingPose(qSpec));
    made.push(r);
    if (withMikoy) { const m = createMikoy(scene, { pose: "idle" }); m.update(1 / 60, 0); m.root.parent = holder; m.root.position.x = -1.35; }
    return r;
  };
  let halfH, camX = 0, camY = 0;
  if (sheet) {
    halfH = H0 / 2 / pxm;
    const wx = (px) => -(px - 672) / pxm, wy = (py) => (378 - py) / pxm;
    for (const [v, px, gy] of COLS) addOne(v, wx(px), wy(gy), q.get("props") || "none", false);
    metric(wy(350), 2 * halfH * 16 / 9 + 1); metric(wy(651), 2 * halfH * 16 / 9 + 1);
    const ws = (WAND_COL.bottom - WAND_COL.top) / pxm / 1.3; // the callout: enlarged like the sheet's
    const wn = new TransformNode("wand-callout", scene); wn.position.set(wx(WAND_COL.x), wy(WAND_COL.bottom), 0); wn.scaling.setAll(ws);
    buildWandMesh(scene, g0, { parent: wn });
    window.__pupLabels = () => {
      labels.textContent = "";
      const sc = window.innerHeight / H0, sx = (px) => window.innerWidth / 2 + (px - 672) * sc, sy = (py) => window.innerHeight / 2 + (py - 378) * sc;
      for (const gy of [350, 651]) for (const y of [0, 1, 2, 2.5]) label(`${y.toFixed(1)}M`, sx(48), sy(gy - y * pxm) - 1, "font-size:14px;font-weight:500");
      for (const [v, px, gy] of COLS) label(NAME[v], sx(px), sy(gy) + 20, `font-size:${Math.round(15 * sc)}px`);
      label("PROP: CRESCENT", sx(WAND_COL.x), sy(670), `font-size:${Math.round(15 * sc)}px`); label(`MOON WAND (x${ws.toFixed(2)})`, sx(WAND_COL.x), sy(690), `font-size:${Math.round(15 * sc)}px`);
      label(`MAGIC PUPPUPPING - ${made[0].height.toFixed(2)}M | 8-VIEW 3D QA (T158d, ${made[0].tris} TRIS${pass < 4 ? ", PASS " + pass : ""})`, sx(672), sy(50), `font-size:${Math.round(28 * sc)}px;font-weight:800`);
    };
  } else if (posesView || stripView) { // T160: the pose contact sheet (front + 3/4 per pose) or a strip of six frames of one pose
    const cells = posesView ? POSE_SHEET : stripFrames(qPose || "throw"); // (the camera looks down -z: world +x is on the left of the picture)
    const cols = posesView ? 4 : 6, cw = posesView ? 4.3 : 2.3, rh = 3.35, rows = Math.ceil(cells.length / cols);
    const W2 = cols * cw, H2 = rows * rh;
    cells.forEach((c, i) => {
      const cx = W2 / 2 - cw * (i % cols + 0.5), gy = H2 / 2 - rh * (Math.floor(i / cols) + 1) + 0.45;
      const spec = poseSpec(c), lift = ["float", "throw"].includes(spec.state) ? 0.3 : 0;
      const views = posesView ? [["front", 1.05], ["q45", -1.05]] : [["q45", 0]];
      for (const [v, dx] of views) {
        const holder = new TransformNode(`pup-${i}-${v}`, scene); holder.position.set(cx + dx, gy + lift, 0); holder.rotation.y = YAW[v];
        const r = createPuppupping(scene, { parent: holder, pass, props: "hand", name: `boss_magic_puppupping_root-${made.length}` });
        r.applyPose(PP.puppuppingPose(spec)); made.push(r);
      }
      const line = CreateBox(`metric-cell-${i}`, { width: cw - 0.3, height: 1.6 / pxm, depth: 0.001 }, scene); line.position.set(cx, gy, -3); line.material = lineMat; line.isPickable = false;
      c.at = [cx, gy];
    });
    halfH = Math.max(H2 / 2, W2 / 2 / (window.innerWidth / window.innerHeight)) + 0.05; camY = 0; // (the whole sheet / strip fits the window)
    window.__pupLabels = () => {
      labels.textContent = "";
      const sc = window.innerHeight / (2 * halfH), sx = (x) => window.innerWidth / 2 - x * sc, sy = (y) => window.innerHeight / 2 - (y - camY) * sc;
      for (const c of cells) label(c.label, sx(c.at[0]), sy(c.at[1]) + 16, `font-size:${Math.max(11, Math.round(0.2 * sc))}px`);
      label(posesView ? `MAGIC PUPPUPPING - FIGHT POSES (T160)  front | 3/4` : `MAGIC PUPPUPPING - ${(qPose || "throw").toUpperCase()} (T160, 3/4)`, sx(0), sy(H2 / 2) + 14, `font-size:${Math.max(13, Math.round(0.26 * sc))}px;font-weight:800`);
    };
  } else if (copies > 1) { // T160: the Act 1 look: copies of her side by side in the same pose
    for (let i = 0; i < copies; i++) addOne(q.get("view") && YAW[view] !== undefined ? view : "front", (i - (copies - 1) / 2) * 2.3, 0, "hand", false);
    metric(0, 2.3 * copies + 4);
    halfH = Math.max(1.5, (2.3 * copies) / 2 / (window.innerWidth / window.innerHeight) + 0.1); camY = 1.25;
  } else if (view === "prop") {
    const wn = new TransformNode("wand-prop", scene); buildWandMesh(scene, g0, { parent: wn });
    metric(0, 8, [0, 1]);
    halfH = 0.8; camY = 0.66;
  } else if (pivotView) {
    ["front", "q45", "right"].forEach((v, i) => addOne(v, 1.75 - i * 1.75, 0, "hand", false));
    metric(0, 12);
    halfH = 1.62; camY = 1.3;
  } else if (lit) {
    const tilt = new TransformNode("pup-tilt", scene); tilt.position.y = 1.0; tilt.rotation.x = 0.22;
    const spin = new TransformNode("pup-spin", scene); spin.parent = tilt; spin.position.y = -1.0; spin.rotation.y = -0.5;
    const r = createPuppupping(scene, { parent: spin, pass, props: q.get("props") || "hand" }); made.push(r);
    if (q.get("pivots") === "1") pose(r);
    if (qSpec) r.applyPose(PP.puppuppingPose(qSpec));
    const m = createMikoy(scene, { pose: "idle" }); m.update(1 / 60, 0); m.root.parent = spin; m.root.position.x = -1.5;
    const floorMat = new StandardMaterial("viewer-floor", scene); floorMat.diffuseColor = Color3.FromHexString("#F0D6A8"); floorMat.specularColor = Color3.Black(); floorMat.emissiveColor = new Color3(0.32, 0.3, 0.28);
    const floor = CreateDisc("viewer-floor", { radius: 6, tessellation: 40 }, scene); floor.rotation.x = PI / 2; floor.parent = spin; floor.material = floorMat;
    halfH = 1.45; camY = 1.05; camX = -0.55;
  } else { // one view, centred, the wand beside her (or in her hand), Mikoy on request
    const v = YAW[view] !== undefined ? view : "front", withMikoy = q.get("mikoy") === "1";
    addOne(v, withMikoy ? 0.55 : 0, 0, q.get("props") || (qSpec || live ? "hand" : "apart"), withMikoy);
    metric(0, 12);
    halfH = 1.5 * k; camY = 1.25 * k;
  }
  if (!sheet && !posesView && !stripView) window.__pupLabels = () => {
    labels.textContent = "";
    const sy = (y) => window.innerHeight / 2 - (y - camY) * (window.innerHeight / (2 * halfH));
    for (const y of view === "prop" ? [0, 1] : [0, 1, 2, 2.5]) if (!lit) label(`${y.toFixed(1)}M`, 40, sy(y) - 10, "font-size:14px;font-weight:500");
  };
  const cam = new UniversalCamera("cam", new Vector3(camX, camY, 30), scene);
  cam.setTarget(new Vector3(camX, camY, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA; cam.minZ = 0.1; cam.maxZ = 80;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; if (window.__pupLabels) window.__pupLabels(); };
  fit();
  window.addEventListener("resize", fit);
  // the prompt's structured log: every pass's per-part triangles, total, height and bounds, and the final audit
  const passes = [1, 2, 3, 4].map((p) => { const g = puppuppingGeometry({ pass: p }); return { pass: p, tris: g.tris, parts: g.parts, height: +g.height.toFixed(4), bounds: g.bounds }; });
  const fin = puppuppingGeometry({}), audit = auditCharacter(fin);
  for (const p of passes) console.log(`[T158 puppupping] pass ${p.pass}: ${p.tris} tris, height ${p.height} m, bounds min ${p.bounds.min.map((v) => v.toFixed(3))} max ${p.bounds.max.map((v) => v.toFixed(3))}, parts ${JSON.stringify(p.parts)}`);
  console.log(`[T158 puppupping] budget ${JSON.stringify(PART_BUDGET)} audit ${JSON.stringify(audit)}`);
  const warm = await warmShaders(scene, {});
  const materials = [...new Set(made.flatMap((r) => r.meshes.map((m) => m.material)))].map((m) => m.name);
  // T160 &anim=1: the poser live through every state and one-shot in turn (one poser per figure, all in step)
  const show = { i: 0, t: 0, time: 0, posers: live ? made.map(() => PP.createPuppuppingPoser()) : [] };
  if (live) {
    scene.onBeforeRenderObservable.add(() => {
      const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
      show.t += dt; show.time += dt;
      let step = LIVE_SHOW[show.i];
      if (show.t >= step.d) { show.i = (show.i + 1) % LIVE_SHOW.length; show.t = 0; step = LIVE_SHOW[show.i]; }
      const anim = step.anim && show.t >= (step.at || 0) && show.t < (step.at || 0) + step.len ? step.anim : "";
      made.forEach((r, i) => r.applyPose(show.posers[i].step(dt, step.state, anim, show.time)));
      show.label = step.state + (anim ? " + " + anim : "");
    });
  }
  window.skaPuppupping = { tris: fin.tris, parts: fin.parts, audit, passes, draws: made.reduce((n, r) => n + r.meshes.length, 0), warm, linksAfterWarm: (window.__links || []).length, ready: true,
    materials, copies: made.length, pose: qSpec, live };
  window.skaPuppuppingDebug = { made, show, PP };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T160: the pose contact sheet (view=poses), the strips (view=strip&pose=), the live show (&anim=1); PUPP_RELEASE = the throw's release (PUPP.throwWindup)
const PUPP_RELEASE = 1.0;
const POSE_SHEET = [
  { pose: "idle", label: "IDLE" }, { pose: "shuffle", t: 0.2, time: 0.2, label: "SHUFFLE (skip)" }, { pose: "pose", t: 1, label: "POSE (ta-da!)" }, { pose: "laugh", t: 0.6, label: "LAUGH (Hihihi!)" },
  { pose: "float", label: "FLOAT (lifted 0.3 m)" }, { pose: "throw", t: 0.6, label: "THROW wind-up (t 0.6)" }, { pose: "throw", t: PUPP_RELEASE, label: "THROW release (t 1.0)" }, { pose: "bat", t: 0.25, label: "BAT (t 0.25)" },
  { pose: "dizzy", t: 1, time: 0.9, label: "DIZZY" }, { pose: "tangled", label: "TANGLED" }, { pose: "pull", label: "PULL (strings)" }, { pose: "friendly", t: 1, time: 0.27, label: "FRIENDLY (wave)" },
];
function stripFrames(name) {
  const T = { throw: [0, 0.3, 0.55, 0.8, 0.9, 1.0], bat: [0, 0.06, 0.1, 0.15, 0.22, 0.4], laugh: [0.1, 0.3, 0.5, 0.75, 1.0, 1.3], dizzy: [0, 0.6, 1.2, 1.8, 2.4, 3.0] }[name] || [0, 0.5, 1, 1.5, 2, 2.5];
  const clocked = ["throw", "bat", "laugh"].includes(name); // t = seconds into the throw / the one-shot; else the free-running clock moves
  return T.map((t) => (clocked ? { pose: name, t, time: 1, label: `t ${t.toFixed(2)} s` } : { pose: name, t: 1 + t, time: t, label: `time ${t.toFixed(1)} s` }));
}
const LIVE_SHOW = [
  { state: "idle", d: 3 }, { state: "shuffle", d: 3 }, { state: "pose", d: 2.2 }, { state: "pose", d: 2.2, anim: "laugh", at: 0.2, len: 1.4 },
  { state: "float", d: 2.2 }, { state: "throw", d: 1.0 }, { state: "float", d: 1.6 }, { state: "float", d: 1.4, anim: "bat", at: 0.4, len: 0.4 },
  { state: "dizzy", d: 3.5 }, { state: "tangled", d: 3 }, { state: "pull", d: 3.5 }, { state: "friendly", d: 4 },
];

// T76 dev option ?model=gate[&view=front|back|right|left|q45|q315|top|bottom]: the stone gate alone on a plain light background,
// orthographic camera, same 8 views as the reference sheet team/art/gate-sheet.jpg (front = the side Mikoy walks up to).
async function gateViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  const { buildGoal } = await import("./world/pieces.js");
  scene.clearColor = new Color4(0.9, 0.9, 0.9, 1);
  buildLight(scene, config.world);
  const gate = buildGoal(scene, { x: 0, y: 0, z: 0, yaw: 0 });
  const PI = Math.PI;
  // yaw (turn of the gate), tilt (the camera looks down by this much)
  const v = { front: [PI, 0.04], back: [0, 0.04], right: [PI / 2, 0.04], left: [-PI / 2, 0.04], q45: [PI + 0.6, 0.62], q315: [PI - 0.6, 0.62], top: [PI, PI / 2], bottom: [PI, -PI / 2] }[view] || [PI, 0.04];
  const tilt = new TransformNode("gate-tilt", scene);
  tilt.position.set(0, 2.1, 0);
  tilt.rotation.x = v[1];
  const spin = new TransformNode("gate-spin", scene);
  spin.parent = tilt;
  spin.position.set(0, -2.1, -0.3);
  spin.rotation.y = v[0];
  gate.root.parent = spin;
  const cam = new UniversalCamera("cam", new Vector3(0, 2.1, 30), scene);
  cam.setTarget(new Vector3(0, 2.1, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.minZ = 0.1;
  cam.maxZ = 80;
  const halfH = 2.75;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  window.skaGate = { tris: gate.tris, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T139b dev option ?model=seal[&lit=1][&view=front|q45|side|top|sheet]: Spoke 4's seal object alone (the biscuit pedestal of
// world/dessert/sealGeo.js and its candy medallion; dark: the sparkle column over it, lit: the crystals round it), orthographic, on a plain light
// background. view=sheet: dark (top row) and lit (bottom row) in the four views (team/art/seal-sheet.jpg). The column is drawn shorter here.
// window.skaSeal = { tris: { pedestal, medallion, beam, crystals }, ready }.
// T154 dev viewer ?model=balloon[&view=front|side|top|basket|sheet]: the giant cotton-candy balloon alone (basket on a plain floor at y 0, the
// door toward the camera on "front"), orthographic, the hub's light block. sheet = front / side / top / a close-up of the basket in a row
// (team/art/dessert-balloon-qa.jpg). The envelope stands still (no sway). window.skaBalloon = { tris, ... }.
async function balloonViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "sheet";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  await import("@babylonjs/core/Engines/Extensions/engine.rawTexture");
  const { buildBalloon } = await import("./world/dessert/balloon.js");
  const { balloonPlan } = await import("./world/dessert/hubPlan.js");
  scene.clearColor = Color4.FromHexString("#F7F3ECFF");
  buildLight(scene, config.world);
  let theme = resolveTheme("dessert");
  const data = await (await fetch("stages/candy.json")).json();
  if (data.light) theme = { ...theme, light: { ...theme.light, ...data.light } };
  applyTheme(theme, scene);
  applyStageLight(scene, theme.light, data.naturalLight || null, null);
  scene.fogEnabled = false;
  const mat = (name, e, spec, pw) => { const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(e, e, e); m.specularColor = new Color3(spec, spec, spec); m.specularPower = pw; return m; };
  const opaque = mat("viewer-opaque", 0.4, 0, 8), glaze = mat("viewer-glaze", 0.62, 0.42, 28); // the hub's matDessertOpaque / matDessertGlaze numbers
  const floorMat = mat("viewer-floor", 0.36, 0, 8); floorMat.diffuseColor = Color3.FromHexString("#FFF6E6");
  const PI = Math.PI, plan = balloonPlan({ balloon: { x: 0, z: 0, door: 90 }, tier3: { top: 0 } }); // (door bearing 90 = toward +z: the camera)
  // [turn about y, camera tilt, centre height, scale]
  const V = { front: [0, 0.05, 6.9, 1], side: [PI / 2, 0.05, 6.9, 1], top: [0, PI / 2 - 0.001, 0, 1], basket: [-0.45, 0.42, 0.7, 1.8] };
  const cells = view === "sheet" ? [["front", 14.6], ["side", 4.9], ["top", -4.9], ["basket", -14.6]] : [[V[view] ? view : "front", 0]]; // (the camera looks down -z: +x is on the left)
  let tris = 0;
  for (const [v, x] of cells) {
    const [turn, tilt, cy, k] = V[v];
    const tiltN = new TransformNode(`balloon-tilt-${v}`, scene); tiltN.position.set(x, 0, 0); tiltN.rotation.x = tilt;
    const spin = new TransformNode(`balloon-spin-${v}`, scene); spin.parent = tiltN; spin.rotation.y = turn; spin.scaling.setAll(k); spin.position.y = -cy * k;
    const b = buildBalloon(scene, plan, { opaque, glaze, shadows: false });
    b.setVisible(true);
    for (const m of b.meshes) { m.unfreezeWorldMatrix(); m.parent = spin; }
    if (v === "basket") b.meshes[2].setEnabled(false); // (the close-up: the basket, its rig's feet and the pegs)
    const floor = CreateDisc(`balloon-floor-${v}`, { radius: v === "top" ? 4.6 : v === "basket" ? 2.7 : 3.4, tessellation: 40 }, scene); floor.rotation.x = PI / 2; floor.position.y = -0.003; floor.parent = spin; floor.material = floorMat;
    tris = b.tris;
  }
  const cam = new UniversalCamera("cam", new Vector3(0, 0, 60), scene);
  cam.setTarget(new Vector3(0, 0, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA; cam.minZ = 0.1; cam.maxZ = 200;
  const halfH = view === "sheet" ? 9.2 : view === "basket" ? 3.4 : 8.2;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  window.skaBalloon = { tris, view, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

async function sealViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front", litQ = q.get("lit") === "1";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  const { VertexData } = await import("@babylonjs/core/Meshes/mesh.vertexData");
  const { RawTexture } = await import("@babylonjs/core/Materials/Textures/rawTexture");
  const { Texture } = await import("@babylonjs/core/Materials/Textures/texture");
  await import("@babylonjs/core/Engines/Extensions/engine.rawTexture");
  const { drawSealPedestal, sealMedallionGeo, sealBeamGeo, sealCrystalsGeo, SEAL_GEO } = await import("./world/dessert/sealGeo.js");
  const { biscuitImage, biscuitUVs } = await import("./world/dessert/biscuitTex.js");
  const { newGeo } = await import("./world/dessert/kit.js");
  scene.clearColor = new Color4(0.93, 0.91, 0.94, 1);
  buildLight(scene, config.world);
  applyTheme(resolveTheme("dessert"), scene);
  const mat = (name, o) => { const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(o.e, o.e, o.e); m.specularColor = new Color3(...o.s); m.specularPower = o.p || 8; if (o.tex) m.diffuseTexture = o.tex; return m; };
  const bi = biscuitImage(), tex = RawTexture.CreateRGBATexture(bi.data, bi.w, bi.h, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
  const M = { biscuit: mat("v-biscuit", { e: 0.46, s: [0.08, 0.07, 0.06], tex }), sugar: mat("v-sugar", { e: 0.5, s: [0.26, 0.22, 0.24], p: 9 }), candy: mat("v-candy", { e: 0.42, s: [0.42, 0.38, 0.48], p: 16 }), glow: mat("v-glow", { e: 0.95, s: [0, 0, 0] }) };
  const mesh = (name, g, m, parent) => { const me = new Mesh(name, scene), vd = new VertexData(); vd.positions = g.positions; vd.normals = g.normals; vd.colors = g.colors; vd.indices = g.indices; if (g.uvs) vd.uvs = g.uvs; vd.applyToMesh(me); me.material = m; me.parent = parent; return me; };
  const sd = { x: 0, z: 0, rim: 0, bottom: -2.6, r: 2.0, knobs: [0, 1, 2, 3].map((k) => [Math.sin(Math.PI / 4 + (k * Math.PI) / 2) * 1.72, Math.cos(Math.PI / 4 + (k * Math.PI) / 2) * 1.72]), knobR: 0.22, knobH: 0.1 };
  const gB = newGeo({}, { uv: true }), gS = newGeo();
  drawSealPedestal(gB, gS, sd);
  biscuitUVs(gB, 0, gB.indices.length / 3, { cyl: { cx: 0, cz: 0, r: 1.7 } });
  const med = [sealMedallionGeo({ lit: false }), sealMedallionGeo({ lit: true })], beam = sealBeamGeo(3.4), crys = sealCrystalsGeo(1.7);
  const PI = Math.PI;
  const V = { front: [0, 0.05], q45: [PI / 4, 0.5], side: [PI / 2 + 0.25, 0.22], top: [0, PI / 2] }; // [turn about y, camera tilt]
  const cells = view === "sheet" ? [0, 1].flatMap((l) => ["front", "q45", "side", "top"].map((v, i) => ({ v, lit: !!l, x: (1.5 - i) * 6.2, y: l ? -3.6 : 3.6 }))) : [{ v: V[view] ? view : "front", lit: litQ, x: 0, y: 0 }];
  for (const c of cells) {
    const tilt = new TransformNode(`seal-tilt-${c.v}-${c.lit}`, scene); tilt.position.set(c.x, c.y + 0.3, 0); tilt.rotation.x = V[c.v][1];
    const spin = new TransformNode(`seal-spin-${c.v}-${c.lit}`, scene); spin.parent = tilt; spin.position.set(0, -0.3, 0); spin.rotation.y = V[c.v][0];
    mesh("v-ped-b", gB, M.biscuit, spin); mesh("v-ped-s", gS, M.sugar, spin);
    const mn = new TransformNode("v-med", scene); mn.parent = spin; mn.position.y = 0.14 - (c.lit ? 0.05 : 0); void SEAL_GEO;
    mesh("v-med", med[c.lit ? 1 : 0], c.lit ? M.glow : M.candy, mn);
    mesh(c.lit ? "v-crys" : "v-beam", c.lit ? crys : beam, M.glow, mn);
  }
  const cam = new UniversalCamera("cam", new Vector3(0, 0, 40), scene);
  cam.setTarget(new Vector3(0, 0, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA; cam.minZ = 0.1; cam.maxZ = 100;
  const halfH = view === "sheet" ? 7.4 : 3.6;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  const t = (g) => g.indices.length / 3;
  window.skaSeal = { tris: { pedestal: t(gB) + t(gS), medallion: t(med[0]), beam: t(sealBeamGeo()), crystals: t(crys) }, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T83 dev option ?model=house[&variant=a..e][&view=front|back|left|right|iso1|iso2|top|bottom|sheet]: the log cabin alone on a plain
// light background, orthographic, same 8 views as team/art/house-sheet.jpg (front = the door side). view=sheet: all five variants in a row.
// T85: ?model=hall[&view=...] shows the clock-tower town hall the same way (larger framing).
async function houseViewer(hall = false) {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front";
  const variant = q.get("variant") || "a";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  const { createVillageMaterials, buildHouses } = await import("./world/village/houses.js");
  const { buildHall } = hall ? await import("./world/village/hall.js") : {};
  scene.clearColor = new Color4(0.9, 0.9, 0.9, 1);
  buildLight(scene, config.world);
  applyTheme(resolveTheme("snow"), scene); // the village's snow lights
  const mats = createVillageMaterials(scene);
  const PI = Math.PI;
  // [turn of the house about y, camera tilt, pivot height, half view height]
  const ph = hall ? 5.6 : 3.7, pi = hall ? 5.0 : 3.0;
  const v = { front: [0, 0.04, ph], back: [PI, 0.04, ph], left: [-PI / 2, 0.04, ph], right: [PI / 2, 0.04, ph], iso1: [-0.6, 0.5, pi], iso2: [0.6, 0.5, pi], top: [0, PI / 2, 3.0], bottom: [PI, -PI / 2, 3.0], sheet: [0, 0.62, 3.0] }[view] || [0, 0.04, ph];
  const tilt = new TransformNode("house-tilt", scene);
  tilt.position.set(0, v[2], 0);
  tilt.rotation.x = v[1];
  const spin = new TransformNode("house-spin", scene);
  spin.parent = tilt;
  spin.position.set(0, -v[2], 0);
  spin.rotation.y = view === "sheet" ? 0 : v[0];
  const placements = view === "sheet" ? "abcde".split("").map((id, i) => ({ variant: id, x: (2 - i) * 8, z: 0, yaw: -0.6 })) : [{ variant, x: 0, z: 0, yaw: 0 }];
  const out = hall ? buildHall(scene, mats, { x: 0, z: 0, yaw: 0 }, { parent: spin, freeze: false }) : buildHouses(scene, mats, placements, { parent: spin, freeze: false });
  const cam = new UniversalCamera("cam", new Vector3(0, v[2], 30), scene);
  cam.setTarget(new Vector3(0, v[2], 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.minZ = 0.1;
  cam.maxZ = 80;
  const halfH = hall ? (view === "top" || view === "bottom" ? 8.2 : view.startsWith("iso") ? 9.2 : 8.0) : view === "sheet" ? 9.5 : v[2] > 3.5 ? 4.85 : 5.8;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  window.skaHouse = { tris: out.tris, houses: out.houses, ready: true };
  if (hall) window.skaHall = { tris: out.tris, draws: out.meshes.length, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T95 dev option ?model=npc&type=elder_man|elder_woman|adult_man|adult_woman|child[&view=front|back|left|right|iso1|iso2|top|bottom|lineup]
// [&pose=idle|walk|nod][&t=<seconds or walk phase>]: one village NPC alone on a plain light background, orthographic, the same 8 views as
// the sheets team/art/npc-*.jpg. view=lineup: all five next to Mikoy. window.skaNpc = { tris, draws, ... } for the compare tools.
async function npcViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front";
  const type = q.get("type") || "elder_man";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  const { createVillageMaterials } = await import("./world/village/houses.js");
  const { buildNpc } = await import("./world/village/npcs.js");
  const { NPC_TYPES, NPC_HEIGHT, NPC_VARIANTS } = await import("./world/village/npcGeo.js");
  scene.clearColor = new Color4(0.9, 0.9, 0.9, 1);
  buildLight(scene, config.world);
  applyTheme(resolveTheme("snow"), scene);
  const mats = createVillageMaterials(scene);
  const shadowMat = new StandardMaterial("shadowMat", scene);
  shadowMat.diffuseColor = Color3.Black(); shadowMat.emissiveColor = Color3.Black(); shadowMat.specularColor = Color3.Black();
  shadowMat.alpha = config.world.shadowAlpha; shadowMat.backFaceCulling = false;
  const PI = Math.PI, poseName = q.get("pose") || "idle", t = Number(q.get("t")) || (poseName === "walk" ? 0.8 : poseName === "nod" ? 0.25 : 0);
  const lineup = view === "lineup";
  const allVariants = lineup && q.get("variants") === "1"; // T97: &variants=1 -> the 12 villagers (every colour variant), close together
  const items = allVariants ? NPC_TYPES.flatMap((ty) => NPC_VARIANTS[ty].map((_, k) => [ty, k])) : (lineup ? NPC_TYPES : [type]).map((ty) => [ty, Number(q.get("variant")) || 0]);
  const gap = allVariants ? 0.5 : 0.62;
  const h = NPC_HEIGHT[type] || 1.3, py = lineup ? 0.65 : h * 0.5;
  const v = { front: [0, 0.03], back: [PI, 0.03], left: [PI / 2, 0.03], right: [-PI / 2, 0.03], iso1: [-0.6, 0.45], iso2: [0.6, 0.45], top: [0, PI / 2], bottom: [PI, -PI / 2], lineup: [0, 0.03] }[view] || [0, 0.03];
  const tilt = new TransformNode("npc-tilt", scene);
  tilt.position.set(0, py, 0);
  tilt.rotation.x = v[1];
  const spin = new TransformNode("npc-spin", scene);
  spin.parent = tilt;
  spin.position.set(0, -py, 0);
  spin.rotation.y = v[0];
  let tris = 0, draws = 0;
  const made = items.map(([ty, variant], i) => {
    const n = buildNpc(scene, mats, ty, { parent: spin, shadowMat, variant });
    if (n.shadow && (view === "top" || view === "bottom")) n.shadow.setEnabled(false);
    n.root.position.x = lineup ? (allVariants ? (i - (items.length - 1) / 2) * gap : (i - 2) * 0.62 + 0.62) : 0;
    n.pose(poseName === "walk" || poseName === "nod" ? poseName : "idle", t);
    tris += n.tris; draws += n.meshes.length;
    return n;
  });
  if (lineup) { // Mikoy at the left end, for scale
    const mikoy = createMikoy(scene, { pose: "idle" });
    mikoy.update(1 / 60, 0);
    mikoy.root.parent = spin;
    mikoy.root.position.x = allVariants ? -(items.length * gap) / 2 - 0.45 : -1.55;
  }
  const cam = new UniversalCamera("cam", new Vector3(0, py, 30), scene);
  cam.setTarget(new Vector3(0, py, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.minZ = 0.1;
  cam.maxZ = 80;
  const halfH = lineup ? (allVariants ? 0.9 : 0.95) : view === "top" || view === "bottom" ? h * 0.42 : view.startsWith("iso") ? h * 0.6 : h * 0.585;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  const warm = await warmShaders(scene, {}); // the same warm-up the game runs before play: the skinned variant is compiled here
  window.skaNpc = { tris, draws, perNpc: made.map((n) => ({ tris: n.tris, draws: n.meshes.length + (n.shadow ? 1 : 0) })), warm, linksAfterWarm: (window.__links || []).length, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T123 dev option ?model=mikoy[&outfit=dress|winter][&view=front|back|left|right|q45|q315|top|bottom|sheet][&pose=<state>]: Mikoy alone on
// a plain light background, orthographic, the 8 views of the owner's sheet team/art/mikoy-winter-ref.jpg (view=sheet: all 8 in two rows).
// window.skaMikoy = { tris: { dress, winter }, outfit, ready } for the shot tools.
async function mikoyViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front";
  const outfit = q.get("outfit") === "winter" ? "winter" : "dress";
  const poseName = q.get("pose") || "idle";
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  scene.clearColor = new Color4(0.9, 0.9, 0.9, 1);
  buildLight(scene, config.world);
  const PI = Math.PI, py = 0.62;
  const V = { front: [0, 0], back: [PI, 0], left: [-PI / 2, 0], right: [PI / 2, 0], q45: [-PI / 4, 0.3], q315: [PI / 4, 0.3], top: [0, PI / 2], bottom: [0, -PI / 2] };
  const sheet = view === "sheet";
  const list = sheet ? ["front", "back", "left", "right", "q45", "q315", "top", "bottom"] : [V[view] ? view : "front"];
  let tris = null;
  list.forEach((name, i) => {
    const [turn, tiltX] = V[name];
    const tilt = new TransformNode("mikoy-view-tilt", scene);
    // the camera looks down -Z, so +x is on the left of the screen: the first view goes to the largest x
    tilt.position.set(sheet ? (1.5 - (i % 4)) * 1.25 : 0, sheet ? (i < 4 ? 0.78 : -0.78) : 0, 0);
    tilt.rotation.x = tiltX;
    const spin = new TransformNode("mikoy-view-spin", scene);
    spin.parent = tilt;
    spin.rotation.y = turn;
    const m = createMikoy(scene, { pose: poseName, outfit });
    m.root.parent = spin;
    m.root.position.y = -py;
    m.update(1 / 60, 0);
    if (!tris) {
      const count = () => m.meshes.filter((x) => x.isEnabled()).reduce((t, x) => t + x.getTotalIndices() / 3, 0);
      m.setOutfit("dress"); const dress = count();
      m.setOutfit("winter"); const winter = count();
      m.setOutfit(outfit);
      tris = { dress, winter, all: m.meshes.reduce((t, x) => t + x.getTotalIndices() / 3, 0) };
    }
  });
  const cam = new UniversalCamera("cam", new Vector3(0, 0, 30), scene);
  cam.setTarget(new Vector3(0, 0, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.minZ = 0.1;
  cam.maxZ = 80;
  const halfH = sheet ? 1.6 : 0.78;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  window.skaMikoy = { tris, outfit, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T124 dev option ?model=wolf[&view=front|back|right|left|q45|q315|top|bottom|sheet][&pose=test]: the Ice Wolf Guardian on a plain
// light background, orthographic. Single views show Mikoy beside the wolf for scale. view=sheet: the 8 views laid out like the
// owner's reference team/art/ice-wolf-ref.jpg (best at 1344 x 756; each view at the reference's scale: front / back 52 px per
// metre, sides 39, 3/4 views 46, top / bottom 44). pose=test turns the head and lifts the right front leg (bone check).
// window.skaWolf = { tris, height, warm, ready } for the shot tools. Loaded with a dynamic import (not in the game bundle path).
// T127: &wolfpose=<state> (idle | watch | crouch | charge | slide | crash | dizzy | recover | armoured | breathWindup | breath | defeated) freezes a
// fight pose (wolfPose.js) with that state's extras (armour, crystal cracks, dizzy stars); &t= / &time= / &look= / &melt= / &cracks= tune it.
async function wolfViewer() {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") || "front";
  const { createWolf } = await import("./actors/boss/wolf.js");
  const { Camera } = await import("@babylonjs/core/Cameras/camera");
  scene.clearColor = new Color4(0.9, 0.9, 0.9, 1);
  buildLight(scene, config.world);
  applyTheme(resolveTheme("snow"), scene); // the Snow Mountain's lights
  scene.clearColor = new Color4(0.9, 0.9, 0.9, 1);
  const PI = Math.PI;
  // [turn about y, tilt toward the camera, anchor height on the model, screen x, screen y (sheet px), px per metre]
  const V = {
    front: [0, 0.14, 0, 170, 352, 52], back: [PI, 0.1, 0, 505, 352, 52],
    right: [-PI / 2, 0.08, 0, 838, 317, 39], left: [PI / 2, 0.08, 0, 1176, 317, 39],
    q45: [PI / 4, 0.18, 3.0, 170, 578, 46], q315: [-PI / 4, 0.18, 3.0, 505, 578, 46],
    top: [0, PI / 2, 2.6, 840, 568, 44], bottom: [0, -PI / 2, 2.6, 1180, 568, 44],
  };
  const sheet = view === "sheet";
  const list = sheet ? Object.keys(V) : [V[view] ? view : "front"];
  const wolves = [];
  for (const name of list) {
    const [turn, tiltX, anchor, sx, sy, ppm] = V[name];
    const holder = new TransformNode("wolf-view", scene);
    if (sheet) { holder.position.set(-(sx - 672) / 100, (378 - sy) / 100, 0); holder.scaling.setAll(ppm / 100); }
    else holder.position.set(1.0, anchor ? 0 : -3.0, 0);
    const tilt = new TransformNode("wolf-view-tilt", scene);
    tilt.parent = holder;
    tilt.rotation.x = tiltX;
    const spin = new TransformNode("wolf-view-spin", scene);
    spin.parent = tilt;
    spin.rotation.y = turn;
    const w = createWolf(scene);
    w.root.parent = spin;
    w.root.position.y = -anchor;
    wolves.push(w);
    if (!sheet) { // Mikoy beside the wolf (on the same ground, turned with the yaw views)
      const mikoy = createMikoy(scene, { pose: "idle" });
      mikoy.update(1 / 60, 0);
      const mt = new TransformNode("mikoy-view", scene);
      mt.position.set(-3.4, anchor ? -anchor : -3.0, 0);
      mt.rotation.x = tiltX;
      mt.rotation.y = turn;
      mikoy.root.parent = mt;
    }
  }
  if (q.get("pose") === "test") for (const w of wolves) { // bone check: head turned to its right, right front leg lifted forward
    w.bones.Head.rotation = new Vector3(0, 0.6, 0);
    w.bones.FrontLeg_R_UpperArm.rotation = new Vector3(-1.1, 0, 0);
    w.bones.FrontLeg_R_Forearm.rotation = new Vector3(1.7, 0, 0);
    w.bones.FrontLeg_R_Paw.rotation = new Vector3(0.5, 0, 0);
    w.bones.Tail1.rotation = new Vector3(0, -0.5, 0);
  }
  const wolfPoseName = q.get("wolfpose"); // T127: freeze a fight pose (wolfPose.js STATES), with the fight extras of that state
  if (wolfPoseName) {
    const [{ createWolfExtras }, WP, { createDizzyStars }, { WOLF_SCALE }] = await Promise.all([import("./actors/boss/wolf.js"), import("./actors/boss/wolfPose.js"), import("./actors/boss/arena.js"), import("./actors/boss/wolfModel.js")]);
    const T = Number(q.get("t") || 1), time = Number(q.get("time") || 0.35);
    for (const w of wolves) {
      const pose = WP.wolfPose({ state: wolfPoseName, t: T, time, look: Number(q.get("look") || 0) });
      const ex = createWolfExtras(scene, w), y0 = w.root.position.y, gOff = WP.groundOffset(pose);
      const dy = pose.pz * Math.sin(pose.tilt), dz = pose.pz - pose.pz * Math.cos(pose.tilt);
      w.root.position.set(0, y0 + gOff + dy, dz);
      w.root.rotation.x = pose.tilt;
      for (const [n, r] of Object.entries(pose.bones)) if (w.bones[n]) w.bones[n].rotation = new Vector3(r.x, r.y, r.z);
      if (["armoured", "breathWindup", "breath"].includes(wolfPoseName)) ex.setArmour(Number(q.get("melt") || 0));
      if (wolfPoseName === "dizzy") ex.setCracks(Number(q.get("cracks") || 2));
      if (wolfPoseName === "dizzy" || wolfPoseName === "crash") {
        const stars = createDizzyStars(scene, null), spin = w.root.parent;
        const c = WP.wolfPoint(pose, "Head", [0, 1.15 * WOLF_SCALE, 0.2 * WOLF_SCALE]); // T128: the T129 size (as wolfArena.js WOLF_PT.stars)
        const tick = () => { spin.computeWorldMatrix(true); const p = Vector3.TransformCoordinates(new Vector3(c[0], c[1] + y0 + gOff, c[2]), spin.getWorldMatrix()); stars.update(1 / 60, true, p); };
        tick();
        scene.onBeforeRenderObservable.add(tick);
      }
    }
  }
  const cam = new UniversalCamera("cam", new Vector3(0, 0, 40), scene);
  cam.setTarget(new Vector3(0, 0, 0));
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.minZ = 0.1;
  cam.maxZ = 100;
  const halfH = sheet ? 3.78 : 3.6;
  const fit = () => { const hw = halfH * engine.getAspectRatio(cam); cam.orthoTop = halfH; cam.orthoBottom = -halfH; cam.orthoLeft = -hw; cam.orthoRight = hw; };
  fit();
  window.addEventListener("resize", fit);
  const warm = await warmShaders(scene, {});
  const b = wolves[0].bounds;
  window.skaWolf = { tris: wolves[0].tris, height: b.max[1], length: b.max[2] - b.min[2], width: b.max[0] - b.min[0], warm, linksAfterWarm: (window.__links || []).length, ready: true };
  engine.runRenderLoop(() => scene.render());
  await fader.fadeIn(0);
}

// T73 dev viewer: freeze the bear in a pose (?model=bear&bearpose=guard|windup|launch|sit). The windup holds a rock
// between the paws, the sit shows the dizzy stars. baseY: the root's standing height in the viewer.
async function poseBearForViewer(bear, name, baseY) {
  const { rigBear, applyBearPose, createDizzyStars } = await import("./actors/boss/arena.js");
  const { bearPose } = await import("./actors/boss/bearPose.js");
  const { CreateIcoSphere } = await import("@babylonjs/core/Meshes/Builders/icoSphereBuilder");
  const rig = rigBear(bear);
  const input = { guard: { phase: "fence", t: 0 }, windup: { phase: "fence", throwT: 1, t: 0 }, launch: { phase: "fence", launchT: 0.35, t: 0 },
    sit: { phase: "open", time: 5, t: 0.4 } }[name] || { phase: "fence", t: 0 };
  applyBearPose(bear, bearPose(input), baseY);
  const at = (node) => { const chain = []; for (let n = node; n; n = n.parent) chain.unshift(n); chain.forEach((n) => n.computeWorldMatrix(true)); return node.getAbsolutePosition().clone(); };
  if (name === "windup") {
    const mat = new StandardMaterial("viewer-rock", scene);
    mat.diffuseColor = new Color3(0.5, 0.5, 0.55);
    mat.emissiveColor = new Color3(0.32, 0.32, 0.35);
    mat.specularColor = Color3.Black();
    const rock = CreateIcoSphere("viewer-rock", { radius: 0.55, subdivisions: 1, flat: true }, scene);
    rock.scaling.set(1, 0.85, 0.95);
    rock.material = mat;
    const mid = at(rig.handR).add(at(rig.handL)).scale(0.5);
    mid.y += 0.12;
    rock.parent = bear.root.parent; // the turntable: the rock turns with the views
    rock.position.copyFrom(Vector3.TransformCoordinates(mid, Matrix.Invert(bear.root.parent.getWorldMatrix())));
  }
  if (name === "sit") {
    const stars = createDizzyStars(scene, null);
    const tick = () => { stars.update(1 / 60, true, at(rig.crown)); };
    tick();
    scene.onBeforeRenderObservable.add(tick);
  }
}

boot().catch((e) => {
  console.error(e);
  const pre = document.createElement("pre");
  pre.style.cssText = "position:fixed;top:8px;left:8px;color:#b00";
  pre.textContent = String(e && e.message ? e.message : e);
  document.body.appendChild(pre);
});
