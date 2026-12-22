"""Bitan fishway. D-110 to D-112, LS-005, November 2019. All units are m.

Blender coordinates +X right bank, +Y downstream, Z = design elevation.
The course follows A1, B1, C, B2, A2. Each return has its own side slot.
"""
from math import ceil, cos, sin, pi


# Finished invert over the 0.20 m pebble bedding. D-111 elevations take
# precedence over the schematic ramp gradients. The flat parts are turns.
REACHES = {
    "A1": (201.5, [(0, 12.50), (19.5, 11.33), (21.5, 11.33)]),
    "B1": (204.0, [(0.5, 10.03), (2.5, 10.03), (19.5, 11.20), (21.5, 11.20)]),
    "C": (206.5, [(0.5, 9.90), (2.5, 9.90), (40, 7.56), (42, 7.56)]),
    "B2": (204.0, [(22, 6.39), (24, 6.39), (40, 7.43), (42, 7.43)]),
    "A2": (201.5, [(22, 6.26), (24, 6.26), (51, 4.44), (53.5, 4.44)]),
}

# D-110 plan. First longitudinal centre, count, flow sense, first slot
# against wall at lower X. Counts and offsets are taken from the plan,
# not from the less detailed schematic baffle marks in the profiles.
ROWS = {
    "A1": (1.05, 10, 1, True),
    "B1": (3.18, 9, -1, True),
    "C": (3.35, 19, 1, False),
    "B2": (25.1, 8, -1, False),
    "A2": (24.85, 14, 1, True),
}
BOTTOM = 3.20  # Simplified underside of the fill. No piles below.
DECK = [(0, 13.8), (6.5, 12.2), (11.0, 12.2), (45, 10.38), (50.5, 10.38)]


def deck_width(y):
    return 3.7 + 3.15 * y / 50.5


def at(section, y):
    if y <= section[0][0]:
        return section[0][1]
    for (a, z0), (b, z1) in zip(section, section[1:]):
        if y <= b:
            return z0 + (z1 - z0) * (y - a) / (b - a)
    return section[-1][1]


def slab(g, name, x, width, section, mat, height=0, depth=None, bevel=.02):
    top = [(y, z + height) for y, z in section]
    if depth is None:
        low = [(top[0][0], BOTTOM), (top[-1][0], BOTTOM)]
    else:
        low = [(y, z - depth) for y, z in top]
    g.yz("Fish." + name, x, x + width, low + top[::-1], mat, bevel)


def baffle(g, name, project):
    """One D-110 slanted vertical-slot wall and counter-stub.

    u is across the local flow. v increases downstream. The foot is
    0.76 m at the wall, 0.52 m at the slot. The nose rakes 0.3:1.
    Only the upper part above the 0.2 m bedding is visible.
    """
    verts, faces = [], []

    def section(foot, h):
        # Near-vertical rear face and a rounded leading edge.
        front = -foot + .30 * (h + .20)
        return [(-foot + .06, 0), (0, 0), (0, h - .07),
                (-.02, h - .02), (-.07, h), (front + .14, h),
                (front + .07, h - .025), (front + .01, h - .08),
                (front - .045, h - .15)]

    def loft(a, b, p, q):
        base = len(verts)
        n = len(p)
        # Keep the downstream face at the same station across the baffle.
        for u, row in ((a, p), (b, q)):
            verts.extend(project(u, v + .38, z) for v, z in row)
        seq = list(range(base, base + n))
        fs = [seq[::-1], [i + n for i in seq]]
        for i in range(n):
            p0, p1 = seq[i], seq[(i + 1) % n]
            fs.append([p0, p1, p1 + n, p0 + n])
        a0, a1, a2 = (project(*c) for c in [(0, 0, 0), (1, 0, 0), (0, 1, 0)])
        if ((a1[0] - a0[0]) * (a2[1] - a0[1]) <
                (a1[1] - a0[1]) * (a2[0] - a0[0])):
            fs = [f[::-1] for f in fs]
        faces.extend(fs)

    loft(0, 1.5, section(.76, 1.30), section(.52, .50))
    stub = [(-.30, 0), (0, 0), (0, .46), (-.04, .50),
            (-.26, .50), (-.30, .46)]
    loft(1.8, 2.0, stub, stub)
    g.mesh("Fish.Slot." + name, verts, faces, "fish", .008)


def channels(g):
    for name, (x, profile) in REACHES.items():
        slab(g, "Foundation." + name, x, 2, profile, "concrete", -.70)
        slab(g, "Floor." + name, x, 2, profile, "wall", -.20, .50)
        slab(g, "Bedding." + name, x, 2, profile, "gravel", 0, .20, .005)
        first, n, sense, low = ROWS[name]
        for i in range(n):
            yc = first + i * 2
            flip = low ^ bool(i % 2)

            def along(u, v, z):
                y = yc + v * sense
                return (x + (2 - u if flip else u), y, at(profile, y) + z)

            baffle(g, name + ".%02d" % (i + 1), along)

    # The four turns each drop 13 cm. The last gate opens laterally
    # towards FG-5, with a closed terminal wall as drawn in D-110.
    for name, x, y, start, end, flow, flip in [
        ("A1_B1", 203.5, 19.5, 11.33, 11.20, 1, False),
        ("B1_C", 206, .5, 10.03, 9.90, 1, True),
        ("C_B2", 206, 40, 7.56, 7.43, -1, False),
        ("B2_A2", 203.5, 22, 6.39, 6.26, -1, True),
        # D-110 shows the short stub by the end wall (higher Y).
        # Leave the slot at Y=53.00–53.30 beyond the FG-5 guide wall.
        ("Outlet", 201, 51.5, 4.44, 4.44, -1, False),
    ]:
        # Width of the shared wall. Bed carried across the slot as a ramp.
        def level(dx):
            return start + (end - start) * (.5 + flow * dx / .50)

        h0, h1 = level(-.25), level(.25)
        vs = [(x + i, y + j, z) for i, a in [(0, h0), (.5, h1)]
              for j, z in [(0, BOTTOM), (2, BOTTOM), (2, a), (0, a)]]
        fs = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
              (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        g.mesh("Fish.Link." + name, vs, fs, "gravel", .005)

        def across(u, v, z):
            # Clamp the bottom at the turn edges where the nose extends
            # past the 0.50 m divider into either of the two level pools.
            dx = flow * (v - .1)
            return (x + .25 + dx, y + (2 - u if flip else u),
                    level(max(-.25, min(.25, dx))) + z)

        baffle(g, name, across)

    def wall(tag, x, name, y0, y1):
        sec = REACHES[name][1]
        span = [(y0, at(sec, y0))] + [(y, z) for y, z in sec if y0 < y < y1]
        span.append((y1, at(sec, y1)))
        slab(g, "Wall." + tag, x, .5, span, "wall", 1.30)

    wall("River.A1", 201, "A1", 0, 21.5)
    wall("River.A2", 201, "A2", 22, 51.5)
    wall("AB.Upper", 203.5, "A1", 0, 19.5)
    wall("AB.Lower", 203.5, "B2", 24, 42)
    wall("AB.Tail", 203.5, "A2", 42.5, 53.5)
    wall("BC.Upper", 206, "B1", 2.5, 21.5)
    wall("BC.Lower", 206, "C", 22, 40)
    wall("Bank.C", 208.5, "C", .5, 42)
    for tag, x0, x1, y, z in [
        ("Upstream", 204, 209, 0, 11.33),
        ("Divider", 201, 206.5, 21.5, 12.63),
        ("Downstream", 203.5, 209, 42, 8.86),
        ("End", 201, 204, 53.5, 5.74),
    ]:
        g.box("Fish.Wall." + tag, x0, x1, y, y + .5, BOTTOM, z, "wall", .025)

    # Quarter-round outside corners at the four turns. Radius estimated
    # from the D-110 plan relative to the 0.5 m side wall.
    corners, faces = [], []
    for name, y, sx, sy in [
        ("A1", 21.5, 1, -1), ("B1", 21.5, -1, -1),
        ("B1", .5, 1, 1), ("C", .5, -1, 1),
        ("C", 42, -1, -1), ("B2", 42, 1, -1),
        ("B2", 22, -1, 1), ("A2", 22, 1, 1),
    ]:
        x, profile = REACHES[name]
        x += 0 if sx == 1 else 2
        z = at(profile, y)
        arc = [(x, y)] + [(x + sx * .5 * (1 - sin(t * pi / 16)),
                           y + sy * .5 * (1 - cos(t * pi / 16)))
                          for t in range(9)]
        if sx != sy:
            arc.reverse()
        k, n = len(corners), len(arc)
        corners.extend((u, v, h) for h in (z, z + 1.30) for u, v in arc)
        faces.extend([list(reversed(range(k, k+n))), list(range(k+n, k+2*n))])
        for i in range(n):
            a, b = k + i, k + (i + 1) % n
            faces.append((a, b, b+n, a+n))
    g.mesh("Fish.Turn.Fillets", corners, faces, "wall")


def platform(g):
    """Right-bank deck. LS-005 rail height 1.2 m, nominal bays 1.6 m.

    The landward edge is a simplified limit derived from the D-110 plan,
    excluding the existing bank. Rail elements are batched in one mesh.
    """
    deck = DECK

    for i, ((a, za), (b, zb)) in enumerate(zip(deck, deck[1:])):
        verts = [(209 + dx, y, h) for y, z in [(a, za), (b, zb)]
                 for dx, h in [(0, BOTTOM), (0, z), (deck_width(y), z), (deck_width(y), BOTTOM)]]
        faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
                 (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        g.mesh("Fish.Deck.%02d" % (i + 1), verts, faces, "concrete", .015)

    rails, quads = [], []
    def beam(a, b, width, lo, hi):
        k = len(rails)
        rails.extend((209.17 + x, y, at(deck, y) + z)
                     for x in [-width / 2, width / 2]
                     for y, z in [(a, lo), (b, lo), (b, hi), (a, hi)])
        quads.extend([k + v for v in face] for face in [
            (3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
            (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])

    def upright(y):
        beam(y - .05, y + .05, .10, 0, 1.2)
        beam(y - .09, y + .09, .18, 0, .055)

    upright(.1)
    for (a, _), (b, _) in zip(deck, deck[1:]):
        a, b = max(.1, a), min(50.4, b)
        count = ceil((b - a) / 1.60)
        d = (b - a) / count
        for j in range(count):
            start, end = a + j * d, a + (j + 1) * d
            upright(end)
            beam(start + .05, end - .05, .085, 1.115, 1.19)
            beam(start + .05, end - .05, .055, .10, .15)
            for r in range(1, 10):
                y = start + .05 + (d - .10) * r / 10
                beam(y - .017, y + .017, .035, .15, 1.115)
    g.mesh("Fish.Rail.LS005", rails, quads, "dark")


def build(g):
    channels(g)
    platform(g)
