# Interactive 3D Christmas Tree

A glowing 3D Christmas tree in a snowy night forest, built with **Three.js** and controlled with **hand gestures** through **MediaPipe Hands**.

**Live demo:** https://biancachen7.github.io/christmas-tree-3d/

## Features

- Procedurally generated scene: layered pine tree, fairy lights, metallic baubles, bows, star, gifts, lanterns and a snowy forest
- Low angle camera that slowly circles the tree, with bloom glow and falling snow
- Five looks: Classic, Warm Gold, Snowfall, Rainbow Spiral, Pink Hearts
- Three effects: lights on/off, a spiral light ribbon that drops down the tree, floating hearts
- Hand gesture control with the webcam
- Debug panel that shows live gesture metrics and can record gestures to JSON and replay them

## Controls

| Action | Keyboard | Gesture |
| --- | --- | --- |
| Switch look | 1 to 5 | |
| Lights on/off | L | Snap (pinch thumb and middle finger, then flick open) |
| Drop light ribbon | S | Stir (draw about 1.5 circles with your index finger) |
| Hearts | H | Heart (both thumbs touching, both index fingers touching) |
| Pause rotation | Space | |
| Start gestures | G | |
| Debug panel | D | |

Drag to orbit, scroll or pinch to zoom.

## Run locally

The webcam only works over https or localhost:

```
python3 -m http.server 8000
```

Then open http://localhost:8000 and press **G**.

## Tech

Three.js (r160), UnrealBloomPass, custom GLSL point shaders, MediaPipe Tasks Vision HandLandmarker. The page is split into `index.html` (markup), `style.css` (styles) and `main.js` (scene, effects and gestures). All tunable parameters and colors sit at the top of `main.js`.
