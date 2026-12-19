# Hero sprites (3D rendered to 2D)

**Current route (d81):** Law's turnaround → Meshy multi-view model, rigged on the UE5 mannequin skeleton → `build_meshy.py` (Quaternius motion, her own texture) → `pack_sprites.py`:

    HERO_GLB=/path/hero_rigged.glb python3 -I tools/hero3d/build_meshy.py /tmp/frames anim Idle_Loop Walk_Loop Jog_Fwd_Loop Jump_Start Jump_Loop Jump_Land
    python3 -I tools/hero3d/pack_sprites.py /tmp/frames next/art/hero3d 30

`build_sprites.py` below is the older d80 route (a stock body dressed by script); kept for reference.

The hero's frames in `next/art/hero3d/` are rendered from a rigged 3D model.
Everything is free and CC0 (no credit needed, commercial use fine):
Quaternius Universal Base Characters (the body), Universal Animation Library
1 and 2 (the motion). Blender runs headless from pip (`pip install bpy`).

    sh tools/hero3d/fetch_assets.sh /tmp/q/x
    QUATERNIUS=/tmp/q/x python3 -I tools/hero3d/build_sprites.py /tmp/frames anim Idle_Loop Walk_Loop Jog_Fwd_Loop Jump_Start Jump_Loop Jump_Land
    python3 -I tools/hero3d/pack_sprites.py /tmp/frames next/art/hero3d 30

`build_sprites.py` dresses the base woman (coat, hood, skirt of the coat,
boots, backpack and straps are shells and boxes riding her skeleton),
retargets the library's motion onto her (world-space bone turns from rest;
her own bone lengths), and renders each frame side-on, orthographic, flat
three-tone shading with a Freestyle outline, 160x200 cells, 150 px tall.
`still` mode renders single poses (`Anim:frame`) to check the look.
`pack_sprites.py` crops all frames to one box and writes one strip per
animation plus `hero3d.json` (cell size, foot anchor, fps, per-frame lowest
pixel). The FBX library imports at 30 fps, hence the `30`.

Library animations worth having next: UAL2 `ClimbUp_1m_RM` (pull-up),
`NinjaJump_*`, `Slide_*`, `Walk_Carry_Loop`; UAL1 `Swim_*`, `Crouch_*`,
`Roll`. Rope swing, ladder and boost poses aren't in either library: they
need key poses set in the script.


Close-up sheets (d101): the clips seen in conversation close-ups, at twice the pixels and half the frames:

    SCALE=2 RATE=24 HERO_GLB=/path/rigged.glb python3 -I tools/hero3d/build_meshy.py /tmp/hd anim Idle_Loop Idle_Talking_Loop
    python3 -I tools/hero3d/pack_close.py /tmp/hd next/art/hero3d

`pack_close.py` finds where the packed cell sits in the render cell by matching frame 0, writes `<clip>@hd.webp` and adds `anims[clip].hd` to hero3d.json. The game loads them only while a talk is on.
