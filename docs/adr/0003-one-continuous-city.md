# The City is one continuous world, not separate District scenes

All Districts of Coral Bay are built together into one shared world, each placed at its own offset, so the Player can walk or drive from one into the next without a loading screen; the invisible edge walls stand only along the City's outer edge, not between neighbouring Districts. We chose this for the open-world feel the genre is about, accepting that the whole City lives in memory and in the physics world at once, so draw calls and colliders must stay within what a browser can carry (a handful of Districts of roughly 300 m each).

## Considered Options

- Separate scenes, one District alive at a time, with a loading screen at each crossing: cheaper per frame, but breaks driving across the City and needs hand-off rules for a Vehicle mid-crossing.
