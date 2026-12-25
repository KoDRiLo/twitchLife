# Sounds

New sounds are generated with Stable Audio 3 (`small-sfx`) through `../stableAudio3SmallSfx` (how: see Sounds in `CLAUDE.md`), the best of several; then cut, normalised and saved as Ogg Vorbis, 44.1 kHz mono. How loud each is played is in `src/browser/clips.ts`.

## Stable Audio 3

The engines that follow their revs, round and round, 12 s generated each. 10 s of each cut out, its slow swells (0.5 s and longer) evened out in every band, so that it is monotonous, and looped with a 0.5 s crossfade. Which Vehicle has which is in `src/browser/engineSounds.ts`, how they follow the revs in `src/browser/audio.ts`:

| File | Seed | Prompt |
| --- | --- | --- |
| `engine-sedan-classic.ogg` | 42 | (5) |
| `engine-tractor.ogg` | 42 | (4) |
| `engine-suv.ogg` | 11 | (2) |
| `engine-big.ogg` | 42 | (2) |

Each seed was one call with all five prompts in this order, on which the result depends:

1. TrackType: SFX, hum of a Volkswagen engine idling, heard inside the car cabin, constant steady loop, only the engine
2. TrackType: SFX, interior car cabin recording, old four-cylinder petrol engine running at constant rpm, smooth low hum, steady
3. TrackType: SFX, classic 1980s sedan engine idling, close-mic under the hood, steady even rhythm, dry, no wind
4. TrackType: SFX, car engine holding constant 2500 rpm, steady monotonous drone, onboard recording, no gear changes
5. TrackType: SFX, vintage car exhaust note at steady idle, warm deep purr, tailpipe close-mic, constant

The racing engines were generated the same way, but their revs rise and fall in the recordings, and the exhaust pops: only the short stretches where they hold one note are used. An 8 s loop is laid out of grains of them (0.35–0.6 s, picked at random, each laid over the last for 0.1 s where the two are most alike, so in phase), its end into its beginning too:

| File | Seed | Prompt | Stretches |
| --- | --- | --- | --- |
| `engine-gt.ogg` | 42 | (1) | 8.8–9.28 s, 9.43–10.08 s |
| `engine-racer.ogg` | 11 | (1) | 8.7–10.3 s |
| `engine-sports.ogg` | 11 | (2) | 5.7–7.1 s |

Each seed was again one call with all five prompts in this order:

1. TrackType: SFX, GT race car engine holding constant high rpm, onboard cockpit recording, steady aggressive drone, no gear changes
2. TrackType: SFX, racing V8 engine at constant 6000 rpm, loud raw exhaust, steady monotonous roar, only the engine
3. TrackType: SFX, race car straight-six engine at steady 5000 rpm, metallic howl, onboard recording, constant loop, no wind
4. TrackType: SFX, 1980s touring car racing engine, constant rpm, deep growling exhaust note, tailpipe close-mic, steady
5. TrackType: SFX, flat-plane race car engine at constant rpm, high-pitched steady scream, close-mic, dry

## AudioGen (older)

Made with the model used before, AudioGen (`facebook/audiogen-medium`), through `../audioCraftModel/generate.py`; 16 kHz mono. One that is made anew is made with Stable Audio 3, and moves up.

Once at a time, 2.5 s generated (the Blast 3.5 s, the Pickup 2 s), cut to the one sound and faded out:

| File | Cut to | Prompt |
| --- | --- | --- |
| `pistol.ogg` | 0.6 s | single gunshot from a 9mm pistol, sharp loud crack, close up, outdoors |
| `shotgun.ogg` | 0.9 s | single shotgun blast, deep powerful boom, close up, outdoors |
| `smg.ogg` | 0.28 s | one single shot from a submachine gun, short dry punchy pop, close up |
| `rifle.ogg` | 0.5 s | single assault rifle gunshot, hard sharp crack, close up, outdoors |
| `cannon.ogg` | 2 s | single cannon shot, loud boom, echo |
| `door.ogg` | 0.44 s | Old sedan car door unlatching and swinging open, close up, no other sounds |
| `catch-fire.ogg` | 2 s | fire igniting with a sudden whoosh, flames roaring and crackling |
| `blast.ogg` | 3.3 s | huge car explosion, powerful deep blast, debris falling after |
| `reload-start.ogg` | 1.1 s | pistol magazine taken out and a new magazine inserted, gun reload, close up |
| `reload-finish.ogg` | 0.6 s | gun slide racked, metallic cocking click, close up |
| `pump.ogg` | 0.55 s | pump action shotgun racked once, close up |
| `bullet-hit.ogg` | 0.35 s | bullet hitting flesh, short dull thud impact |
| `bodywork.ogg` | 0.6 s | bullet hitting a metal car door, hard metallic clank |
| `ricochet.ogg` | 0.6 s | bullet ricochet whizzing off a concrete wall |
| `punch.ogg` | 0.35 s | single punch hitting a body, short fist impact |
| `punch-heavy.ogg` | 0.5 s | one very heavy punch, deep powerful body blow impact |
| `whoosh.ogg` | 0.45 s | fast arm swing through the air, short whoosh |
| `knocked-down.ogg` | 0.7 s | human body falling on the ground, heavy thud |
| `damage.ogg` | 0.7 s | person hit hard, dull body impact with male grunt of pain |
| `clatter.ogg` | 0.9 s | metal gun dropped on concrete floor, clattering |
| `crate.ogg` | 1.2 s | wooden crate smashed to pieces, wood breaking |
| `hydrant.ogg` | 1.6 s | metal fire hydrant broken off by a car, heavy metal clang, water bursting out |
| `lamp-post.ogg` | 1.8 s | street lamp post crashing down, metal crash and glass shattering |
| `splash.ogg` | 1.5 s | person falling into deep water, big splash |
| `struggle.ogg` | 0.5 s | person struggling in water, splashing and bubbling |
| `launch.ogg` | 1.5 s | rocket missile launch, rushing whoosh |
| `incoming.ogg` | 1 s | missile flying towards, whistling shriek getting louder and higher |
| `pickup.ogg` | 0.17 s | Short retro video game pickup sound, quick bright electronic blip, no other sounds |
| `wanted-up.ogg` | 0.7 s | short police alert beep, two quick high electronic tones |
| `wanted-down.ogg` | 0.7 s | soft descending electronic tone, single gentle notification |

Round and round, 4 s generated, a steady stretch of it cut out and its end crossfaded (80 ms) into its beginning:

| File | Prompt |
| --- | --- |
| `engine-idle.ogg` | car engine idling, steady low rumble, close up, no other sounds |
| `engine-driving.ogg` | car engine revving at constant high rpm, steady drone, driving |
| `horn-high.ogg` | car horn held down, continuous steady honk, two-tone beep, no pause |
| `horn-low.ogg` | large truck horn, one long continuous low blast |
| `siren-wail.ogg` | slow ambulance siren wail, one long pitch rise and then long fall, close up |
| `siren-yelp.ogg` | police car siren, fast yelp, close up |
| `waves.ogg` | calm ocean waves washing on a sandy beach, steady |
| `jet.ogg` | fighter jet engine roaring, steady loud turbine roar, close up |
