# Stack options for Super Koy Adventure

**Recommendation:** Build the first prototype in Babylon.js (D), packaged with Capacitor for the Android APK and published as a Home-Screen web app for iPhone. It has a follow camera with collision, a gamepad manager, a virtual joystick and physics plugins built in, and its code is all text that agents can write and test. Godot 4 (B) is the strongest runner-up for platformer feel, but its iPhone web build is the biggest risk. Three.js (A) is a close alternative if you want the lightest runtime and will write the camera and character code yourself. Run the movement prototype (below) in Babylon and Godot before committing.

I could not browse or run anything. **Everything here is Guess (general knowledge) unless marked Fact (from the brief).** The "Verify" list at the end says what to check. No familiarity bonus is given to any stack.

## What the brief requires (Fact: `team/00_brief.md`)
- 3D platformer for a 7-year-old, linear stages, 3 short stages of 3-5 minutes (lines 6-12, 25).
- Walk, sprint, jump and magic shot, with touch first and an optional Bluetooth gamepad (lines 12, 21).
- A behind-the-character camera, with free movement so she can turn and walk backwards along the stage (line 22).
- Platforms are Android phone, Android tablet and iPhone, with at least 30 fps on a mid-range Android phone (lines 20, 34).
- Distribution: an APK on GitHub Releases and an iPhone Home-Screen web app on GitHub Pages, with no app stores (line 27).
- Good controls matter most. Forgiving jump timing (coyote time, jump buffering) is still to be tuned (lines 5, 51).

## The constraint that shapes everything (Guess, verify)
A free iPhone install without an Apple Developer account (about 99 USD per year) realistically means a **web app on the Home Screen**. A native iOS build needs a Mac and a paid account. So the iPhone web performance of the engine decides the stack. Android can use an APK built free in the cloud.

## Comparison

| Criterion | A: Three.js + Capacitor | B: Godot 4 (web + Android export) | C: Unity WebGL + Android | D: Babylon.js (or PlayCanvas) + Capacitor |
|---|---|---|---|---|
| 30+ fps on mid-range Android and iPhone web | Good for low-poly stages. Light runtime, and you tune it yourself. | Android native: good. iPhone web: riskiest. Large Wasm engine, high memory, slow start. Single-thread web export avoids the special-header problem on GitHub Pages. | Android native: good. iPhone WebGL: big builds often hit memory limits. | Good. A bit larger than Three.js, with built-in optimisation helpers. PlayCanvas engine is leaner. |
| Touch joystick, jump/sprint/shoot buttons, Bluetooth gamepad | Write the on-screen joystick and buttons (small). Gamepad through the browser Gamepad API, by hand. | Gamepad and action mapping built in. On-screen joystick: write or add-on. | Input System covers touch and gamepad well. | Gamepad manager and GUI virtual joystick built in. PlayCanvas has gamepad and touch APIs. |
| Behind-character free-turning camera with wall collision | By hand: orbit math plus a spring-arm raycast (about 100-200 lines). | Built in: SpringArm3D is made for this. Best out of the box. | Built in via Cinemachine. Strong. | Built in: FollowCamera / ArcRotateCamera with collision checks. Good. |
| Free build and hosting (APK on Releases, web on Pages, no store accounts) | Fully possible on GitHub Actions (Node, Capacitor, Gradle). | Possible but heavy: export templates and Android SDK in CI. Web export is static. | Hardest: CI needs a Unity licence activation and large images. | Fully possible, same type of pipeline as A. PlayCanvas editor is cloud-only, so assets live outside your repo. |
| Download size | Smallest: runtime a few hundred KB, plus assets. | Largest web option: tens of MB for the engine. | Large: 10-50 MB or more for WebGL. | Small to mid: 1-3 MB or more for Babylon (tree-shaking helps). |
| Windows owner with VS Code, no heavy IDE | Ideal. | Godot editor is about 100 MB, standalone and light, but you use its GUI for scenes. | Heavy: multi-GB install, Unity Hub, account login. | Ideal for Babylon (npm + VS Code). PlayCanvas needs its browser editor. |
| How well Claude agents write and test it | Best: pure text, logic can be tested in Node. | Medium: GDScript is text, but scene wiring is editor-bound. Headless tests exist but are niche. | Weak: C# plus editor-bound assets. Tests need the Unity runtime. | Babylon: best (text or TypeScript, big docs, logic testable in Node). PlayCanvas: weak (editor-bound). |
| Platformer feel: coyote time, jump buffering, collision | No built-in character controller. Add Rapier (Wasm) or write capsule collision. Timers are manual. | Best: CharacterBody3D has floor snap and slope handling. Timers are still a few lines of your own code. | Good: CharacterController or Rigidbody. Timers manual. | Ellipsoid collision built in, plus Havok/Cannon plugins. Timers manual. Fine for a gentle platformer. |
| Art pipeline (chibi hero with rig, animals, biomes) | Load glTF/GLB. Characters can be made by script or Blender. | Imports glTF well. Animation tools in the editor are strong. | Strongest asset tooling, but editor-bound. | Loads glTF/GLB with animation. Good. |
| Licensing and cost | MIT, free. | MIT, free. | Personal tier free under a revenue limit. Terms have changed in the past. | Babylon: Apache-2.0, free. PlayCanvas engine: MIT. PlayCanvas editor has paid plans. |

## Risks
1. **iPhone web performance is the biggest unknown for every option,** and worst for B and C. Test on a real iPhone first.
2. **Gamepad on iPhone Home-Screen web apps** may be limited or flaky. Android WebView through Capacitor is probably fine. The brief already makes gamepad optional (line 21).
3. **Camera that turns freely and walks backwards** is the hardest design piece in every stack. Wall clipping and a readable path need a spring-arm raycast, a minimum distance and a fade or push-in near walls.
4. **Game feel for a 7-year-old** (forgiving jumps, big touch targets) needs tuning time in A and D, where you write the controller. B gives a better starting point.
5. **Mid-range phone fps** depends on shadows, draw calls and resolution. Plan a resolution cap, simple shadows (or blob shadows) and a low-poly style.
6. **Distribution choice in the brief (line 27) rules out stores,** so any stack must produce a sideloadable APK and a PWA-style web build.

## Prototype these three first
1. **Movement slice in Babylon.js and Godot web:** walk, sprint, jump (with coyote time and jump buffering), a few walls and gaps, and a free-turning chase camera that never clips walls. Measure fps, download size and start time on a real mid-range Android phone and an iPhone (web). Compare how the movement feels. Add Three.js as a third candidate only if you want the smallest runtime.
2. **Controls:** floating joystick, jump, sprint and shoot buttons, and a Bluetooth gamepad, in the Android APK and in the iPhone Home-Screen app.
3. **Free pipeline end to end for the winner only:** one workflow that builds the APK, attaches it to a GitHub Release, and deploys the web build to GitHub Pages. Install both, and confirm an updated APK installs over the old one.

## Verify (I could not browse)
- Godot 4 web export size and speed on iPhone Safari, and whether single-thread export works on GitHub Pages.
- Unity WebGL memory on iPhone and current free-tier licence terms.
- Gamepad API behaviour in iOS Home-Screen web apps and the Android WebView.
- Current versions and licences of Babylon.js, Three.js, Rapier and PlayCanvas.
- Whether any free iOS sideload route is practical. I assumed not.
