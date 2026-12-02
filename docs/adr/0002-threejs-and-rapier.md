# Three.js for rendering, Rapier for physics

We render with Three.js and simulate with Rapier (WASM) rather than an all-in-one engine such as Babylon.js or PlayCanvas. Rapier ships both a kinematic character controller and a raycast vehicle controller, which cover the demo's two core movement needs, and Three.js keeps us free of an editor and gives the largest ecosystem; the cost is that scene management, game loop and tooling are ours to build.

## Considered Options

- Babylon.js + Havok: more built in, heavier bundle, less control over rendering style.
- PlayCanvas: ties the project to its hosted editor.
