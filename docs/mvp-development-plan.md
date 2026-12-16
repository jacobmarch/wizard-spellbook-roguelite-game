# Wizard Spellbook Roguelite — Browser MVP and development plan

## Vision

A single-player, third-person tactical arena roguelite in which the player learns magic through experimentation. Draw base glyphs in sequence, cast the resulting spell, and discover compact elevated glyphs by successfully casting their base combinations. Knowledge is the lasting reward. Character upgrades and arena choices shape each run.

## Confirmed direction

- Desktop browsers only, with keyboard and mouse. Three.js, TypeScript and Vite. Deploy as static files over HTTPS with no account or backend.
- Over-the-shoulder combat, tactical movement and readable enemy attacks.
- Mix individual glyphs into spells. Simple spells use one or two glyphs. Some combinations of three or more have elevated glyphs.
- Discover an elevated glyph by casting its base combination. The discovery is revealed through play.
- Limited slow time while drawing, and cooldowns for spell use.
- Between encounters, upgrade the character or influence future arenas and enemies. Spell components do not drop as rewards.
- Death resets the run, including upgrades and arena choices. Player knowledge of casting survives.
- Low-poly fantasy visuals. Use reticle aiming or target lock according to the spell.
- Prioritize responsiveness and smooth frame delivery. Target 60 FPS on baseline hardware, with 120 FPS or more on capable hardware.

## Playtest feedback and next implementation

- Allow repeated base glyphs in a sequence of up to three. Fire + Fire creates Fireball, an aimed projectile that explodes on impact. Other authored combinations remain deterministic and order independent.
- Show the base glyph shapes and names during combat. Provide a reference panel with known spell recipes and cooldowns. Hide undiscovered combinations and elevated symbols until learned.
- Let players select up to three known spells between encounters for an on-screen symbol reference. Hotlist entries only help recall a glyph sequence. They never trigger a cast. Draw the sequence to cast it.
- Show a brief discovery popup after each newly learned spell, including its glyph combination and effect. Present an enemy briefing before every encounter, including the first and boss rounds. Describe the actual enemy types, elemental traits, attacks, and useful responses. Combat begins after the player confirms readiness.
- Keep the briefing paused and preserve the selected arena and upgrade. Resume mouse capture from the ready button.
- Verify repeat recipes, shared cooldowns, hotlist persistence, enemy previews and round start transitions in automated tests and a production browser smoke test.

## Core loop

1. Start a fresh run with basic character stats and access to the base glyphs.
2. Enter a compact arena and fight a group of monsters.
3. Draw glyphs one at a time, assemble the sequence, then cast it.
4. A successful cast of a qualifying base combination reveals its elevated glyph. The player can use the shorter glyph on future casts.
5. Between fights, choose a character upgrade and a direction for the next arena.
6. Complete the final boss to win. Death or restart clears all run state.

Start with five encounters, including a boss, and aim for 8–12 minutes per run. Treat duration as a playtest target. For the initial build, keep one arena layout with different elemental themes and enemy rosters.

## Glyphs and spell grammar

### Proposed MVP rules

The following are implementation defaults to test, with room to refine the rules as play develops.

- Start with four base glyphs representing Water, Air, Fire and Earth. Give each a distinct, easy-to-draw shape and visible name in a short tutorial.
- Capture one continuous stroke per glyph. Releasing the draw button adds the recognized glyph to a visible sequence. A separate cast action commits the sequence.
- Allow one to three base glyphs per cast initially. Two-glyph recipes and selected three-glyph recipes are authored explicitly. Repeated glyphs are valid inputs. Unsupported combinations give clear feedback and allow editing.
- Treat ingredient order as interchangeable in the MVP. Store a canonical recipe ID so reordering cannot bypass cooldowns. Evaluate order-sensitive recipes only after testing.
- A recipe defines its effect, cooldown, targeting mode and visual feedback. Not every possible combination needs a recipe. Start with a small authored set.
- Water + Air + Fire can produce Balance. On the first successful cast of that base recipe, reveal the Balance glyph with an animation and a journal entry. Casting the Balance glyph alone invokes the same recipe.
- Elevated glyphs are alternate inputs for their canonical recipes. They share cooldowns and effects with the base form. A player who remembers a glyph can use it in a new run without earning it again.
- Do not reveal undiscovered elevated shapes in menus or reward screens. The base glyphs and their effects provide clues through experimentation.
- Keep elevated glyphs as complete spells in the first MVP. Combining elevated glyphs with other glyphs can be explored later, after defining recursion and balance rules.

### Initial recipe set

Use distinct effects to make experimentation useful. These are proposed starting recipes.

| Input | Result | Targeting |
| --- | --- | --- |
| Water | Water projectile | Reticle |
| Air | Gust that pushes nearby enemies | Self-centered |
| Fire | Fire projectile | Reticle |
| Earth | Brief protective barrier | Self |
| Water + Air | Chilling mist that slows enemies | Ground area |
| Water + Fire | Steam burst | Self-centered |
| Fire + Air | Traveling flame burst | Target lock |
| Earth + Water | Tidal Ward, a damaging field that applies Wet | Ground area |
| Fire + Fire | Fireball, an explosive projectile | Reticle |
| Water + Water | Torrent, a stronger water projectile | Reticle |
| Air + Air | Cyclone, a wider push | Self-centered |
| Earth + Earth | Bulwark, a longer protective barrier | Self |
| Fire + Fire + Fire | Inferno, a burning field | Ground area |
| Water + Air + Fire | Balance field with a short control effect | Ground area |

Keep undiscovered recipes out of the in-game reference. Define effects and balance values in spell data.

## Deterministic spell rules and interactions

A canonical combination always resolves to the same spell ID. The same rule applies to its elevated glyph. Arena themes, enemy types, upgrades and random encounter selection never change the recipe mapping. With the proposed order-independent grammar, Water + Air + Fire resolves to Balance in every arena.

The resolved spell then interacts with the current world state. Define explicit, data-driven rules for spell tags, enemy resistances and vulnerabilities, active statuses, terrain surfaces and run modifiers. Apply modifiers in a documented order so the same inputs produce the same gameplay result.

Examples for playtesting

- A Water projectile always remains a Water projectile. A fire creature may take increased damage, while a water creature may resist it.
- Water can apply Wet to an eligible enemy. A later cold effect can consume Wet to apply a stronger slow.
- A Fire effect can remove an eligible cold status. A water surface could produce steam when struck by Fire if the surface rule is enabled.
- An upgrade can reduce a spell cooldown within a defined limit. It never changes the combination that produces the spell.

Keep initial interactions small and legible. Start with elemental resistance and vulnerability, one status interaction and clear feedback for each. Add terrain reactions only after those rules are readable in combat. Document precedence and limits for simultaneous effects. Test the same recipe in different contexts, including elevated aliases, and verify the expected results.

Encounter selection may use seeded randomness to choose the world state. Recipe resolution itself uses a fixed lookup and never rolls for a spell outcome.
## Recognition and input

| Input | Action |
| --- | --- |
| WASD | Move relative to camera |
| Mouse | Look and aim |
| Space | Dodge |
| Hold right mouse | Draw one glyph using relative mouse movement |
| Release right mouse | Add recognized glyph to the sequence |
| Left mouse | Cast the assembled sequence |
| Backspace | Remove the last glyph |
| Q | Toggle target lock for eligible spells |
| Escape | Pause and release pointer lock |

While drawing, freeze camera rotation and show the virtual stroke. Hold-to-draw uses pointer lock deltas accumulated on a virtual canvas. Prevent the browser context menu during play. Cast toward the reticle or locked target captured when casting begins. Clear the sequence on a successful cast, cancellation, or pause. Reject unknown glyphs with visible feedback. Show the resulting spell name for previously known recipes. For unknown recipes, allow a cast attempt with a brief failure message and no cooldown.

Enter casts the sequence as a keyboard alternative. Hotlist entries are visual mnemonics only. They have no casting input. A journal can show the player's discovered glyphs for reference. An optional keyboard selection mode can enter known base glyphs for testing and accessibility, while using identical spell rules.

Implement recognition independently of the scene. Filter jitter, reject short strokes, resample to a fixed point count, center and scale while preserving aspect ratio, and compare with templates. Support plausible start points and drawing directions. Reject ambiguous matches. Record per-glyph accuracy, false acceptance and recognition time from actual samples. Tune thresholds using those samples.

### Limited slow time

Start with a shared real-time slow-time budget per encounter. For testing, allow 1.5 seconds at 35% simulation speed, then require a 5-second real-time recharge. All glyphs in a sequence share the budget. Ending and restarting a stroke cannot reset it. Movement and combat use simulation time; budget consumption and recharge use real time while playing. Pause freezes both. Tune through playtests.

### Cooldowns and targeting

- Begin with per-recipe cooldowns and a short global cast delay. Set initial cooldowns by effect, and start them only after a successful cast.
- Resolve base and elevated forms to the same recipe ID to prevent cooldown bypass.
- Use reticle aiming for projectiles, ground placement for fields, and target lock for selected homing or targeted spells. Self-centered effects need no target.
- Lock only valid visible targets within range. Release lock on defeat, excessive distance, obstruction or manual cancellation. Show the current target and allow manual aiming for reticle spells.
- Use a shared global cast delay to prevent rapid sequence input from bypassing pacing. Avoid mana in the MVP.

## Run progression

### Character upgrades

Offer three choices after each nonfinal encounter. Choose one and retain it until death or victory. Initial examples include increased maximum health, quicker dodge recovery, improved slow-time recharge and modest cooldown reduction for one element. Define stacking limits and minimum cooldowns. Include occasional healing choices if health carries between fights.

### Arena selection

After an encounter, offer two or three possible next arenas with visible themes and likely enemy types. A frost-themed choice can favor cold effects and enemies while lowering the chance of fire enemies. Themes influence weighted encounter selection and available hazards. They do not guarantee a perfect matchup.

Keep the first implementation to one reusable layout with two or three visual and encounter profiles. Ensure each profile has viable counterplay and all base glyphs remain available. Use a seeded random generator for reproducible runs. Avoid making a single element the only sensible choice in a theme.

### Health and death

Proposed default is to carry health between encounters, with healing available through upgrades. On death, reset health, upgrades, arena history, encounter seed and all active effects. Do not grant permanent stat bonuses. The player can still cast any glyph they remember.

Keep a local journal of discovered recipes and glyph shapes as a convenience. It records knowledge only and never gates casting. Store it in versioned localStorage, with graceful fallback when storage is unavailable. No account or cloud sync is required. Defer mid-run saves for the first prototype.

## Combat and enemies

The player moves around an arena with a shoulder camera, collision, a reticle, health and a dodge with a short invulnerability window. Telegraph attacks and provide recovery windows. Start with a pursuer, then add a ranged caster and a charger. A boss combines readable ground warnings and charges.

Suggested encounter sequence

1. Two pursuers, with a short casting tutorial.
2. Pursuers and a ranged caster.
3. A charger with supporting enemies.
4. A themed mixed encounter.
5. A boss.

Spawn enemies at marked locations with a delay. Clear remaining enemy effects on encounter completion. Keep health and cooldown values in editable data and tune them together.

## Presentation

Use low-poly geometry, distinct silhouettes and luminous glyphs. Prioritize visible attack warnings and spell readability. Show the active glyph sequence, cooldown feedback, health, slow-time budget and locked target. Build a short playable tutorial for drawing, casting, discovery and dodging. Provide sensitivity, volume and quality controls.

## Browser architecture

Use Three.js WebGLRenderer for the scene, HTML/CSS for menus and HUD, and Canvas 2D for gesture feedback. Use Vite to create a static dist directory. Bundle assets with the application and use base-aware URLs for hosts that serve a repository subpath.

Request pointer lock after a Play or Resume click. Use relative mouse deltas for camera rotation and stroke capture. Pause and clear input when the document loses focus or pointer lock. Offer a drag-to-look fallback if pointer lock is unavailable. Show a compatibility message if WebGL fails.

Separate simulation from rendering. Use a fixed simulation step with bounded catch-up and requestAnimationFrame for rendering. Interpolate rendered transforms between simulation steps. Sample input promptly and render camera motion each frame. Use elapsed time for movement and independent real-time clocks for input and slow-time budgets. Avoid forcing rendering to 60 FPS on high-refresh displays.

Cap device pixel ratio, provide quality settings, pool effects and avoid excessive draw calls. Measure frame times and input latency at 60, 120 and 144 Hz where hardware permits. Aim for steady frame pacing and no noticeable input lag. Test integrated graphics and desktop Chrome, Edge, Firefox and Safari on macOS.

Suggested modules

```text
src/
  main.ts
  game/           # state, simulation, run transitions
  input/          # pointer lock, actions, virtual drawing canvas
  gestures/       # templates, recognition, confidence
  spells/         # grammar, recipes, casting, discovery
  player/         # movement, camera, dodge, targeting
  enemies/        # behavior and attack states
  world/          # arena, collision, profiles
  progression/    # upgrades, arena choices, seeded rewards
  ui/             # HUD, menus, journal, tutorial
  data/           # typed recipes, enemies, upgrades
public/assets/
tests/
docs/
```

Keep gameplay rules independent of Three.js scene objects for testing. Start with simple collision and steering in an open arena. Add routing if obstacles cause sticking. Use canonical spell IDs for cooldowns, discoveries and elevated aliases.

## Development milestones

### 1. Movement and responsiveness

Build the Vite project, arena, player, shoulder camera, collision, dodge and pause flow. Verify pointer lock, high-refresh rendering and focus loss. Establish a performance baseline before adding effects.

### 2. One complete cast

Implement one pursuer, health, telegraphs, reticle aiming and one base glyph. Test stroke capture and recognition during movement. Add the shared slow-time budget. Validate frame pacing and input latency.

### 3. Combination and discovery

Add four base glyphs, the sequence buffer, authored pair and triple recipes, and one elevated glyph. Demonstrate that casting the base recipe reveals the elevated shape and that its alias shares the cooldown. Verify remembered glyphs work after a run reset.

### 4. Tactical variety

Add the ranged caster, charger, targeting modes and the boss. Introduce distinct effects, statuses, and safe target-lock release. Playtest the balance of simple and complex casts.

### 5. Run progression

Add character upgrades, arena profiles, seeded choices, five encounters, victory and death screens. Verify upgrades and arena choices reset on death. Add the local knowledge journal and settings.

### 6. Release readiness

Polish visual and audio feedback, onboarding and quality controls. Test the production build through a local HTTP preview and on a static host. Document build and deployment steps. Verify assets load from a subpath and storage failure does not block play.

## Testing

- Unit-test canonical recipes, permutations, invalid combinations, cooldown sharing, elevated aliases, discovery conditions and run resets.
- Test recognition with imperfect, scaled, reversed and unrelated strokes. Report per-glyph accuracy and false acceptance with sample sizes.
- Test slow-time exhaustion and recharge across multiple strokes, pauses and interrupted input.
- Test target loss, casting near walls, simultaneous defeat and victory, delayed effects, and restart.
- Test frame pacing and input latency on high-refresh displays, low-power graphics and under CPU load.
- Observe whether players discover recipes through experimentation, understand the reveal, and use elevated glyphs in combat. Track spell variety, failure rates and time spent drawing.

## Decisions to revisit after the first prototype

- Whether explicit cast confirmation feels better than automatic casting after a brief delay.
- Whether three-glyph sequences are practical under pressure and whether elevated glyphs make discovery rewarding.
- Whether elemental arena weighting produces meaningful choices without encouraging repetitive specialization.
- Whether the initial slow-time budget, targeting assistance and cooldown values feel responsive.
- Whether additional recipe depth or order-sensitive combinations earn their complexity.

These are playtest questions. Begin with movement and one complete cast, then validate the three-glyph discovery loop before expanding the content.
