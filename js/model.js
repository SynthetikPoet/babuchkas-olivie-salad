// Builds the big salad of the home page as a 3D model: the same pieces as the drawing in salad.js, in the same
// places, but solid from every side. Nothing here touches the page or WebGL, so the tests can load it.
//
// The axes are those of salad.js: x goes right, y goes away from the viewer, z goes up, and the rim is at z = 0.
// A model is a list of parts. A part is one mesh and its instances, the copies of that mesh. An instance says
// where the mesh's own x, y and z axes go (`basis`), where its centre goes (`position`), its colours [lit, base,
// shaded], and how many seconds it waits before it falls into the basin (`delay`).

const FALL_SECONDS = 0.5;
const CUBE_ROUNDING = 0.17;
const DILL_HEIGHT = PIECE_SIDE * 0.85;

const ENAMEL_COLORS = ['#FFFFFF', '#F4F7FA', '#B4C4D8'];
const COBALT_COLORS = ['#3A63CC', COBALT, '#16306F'];
const CHIP_COLORS = ['#3B414B', '#2B3038', '#1C2026'];
const DRESSING_COLORS = ['#F0E2B4', '#DCC68C', '#A98B4C'];

// Where the enamel is chipped. The first two are the chips of the drawing, the others are on the far side.
const CHIPS = [
    { angle: 0.66, level: 0.13, size: 8 },
    { angle: -0.47, level: 0.82, size: 7 },
    { angle: 2.5, level: 0.1, size: 7 },
    { angle: -2.2, level: 0.55, size: 5 }
];

const MIN_TILT = 8 * Math.PI / 180;
const MAX_TILT = 72 * Math.PI / 180;
const OPENING_SPIN = 2.6;
const SPIN_FRICTION = 2.2;
const SLOWEST_SPIN = 0.02;

/* ---------- the model ---------- */

function buildSaladModel(recipe) {
    const vessel = VESSELS.basin;
    const random = createRandom(recipe.id + 'basin');
    const cubes = [];
    const balls = [];
    const blobs = [];
    const dill = [];
    const builders = new Map([
        [drawCube, (piece, pose) => cubes.push(...buildCubes(piece, pose, vessel, random))],
        [drawBall, (piece, pose) => balls.push(buildBall(piece, pose, vessel))],
        [drawMayonnaise, (piece, pose) => blobs.push(buildBlob(piece, pose, vessel))]
    ]);

    // the random numbers are used in the same order as in drawPlacedPiece, so every piece lies as it is drawn.
    for (const piece of placePieces(recipe, vessel, random)) {
        const { ingredient } = piece;
        const rotation = [(random() - 0.5) * 1.3, (random() - 0.5) * 1.3, random() * Math.PI];
        const colors = ingredient.alternative && random() < 0.42 ? ingredient.alternative : ingredient.colors;
        const delay = getFallDelay(piece.z / (vessel.radius * MOUND_RATIO) * 0.75 + random() * 0.25);

        const build = builders.get(ingredient.draw);
        if (!build)
            throw new Error(`No 3D shape for this ingredient: ${ingredient.name}`);
        build(piece, { rotation, colors, delay });

        if (random() < 0.13)
            dill.push(buildDillCrumb(piece, delay, random));
    }
    dill.push(...buildDillSprigs(vessel, random));

    return {
        duration: getFallDelay(1.2) + FALL_SECONDS,
        shadow: { mesh: buildTableShadow(vessel), instances: [placeStill(['#16351F', '#16351F', '#16351F'])] },
        parts: [
            { mesh: buildWall(vessel), instances: [placeStill(ENAMEL_COLORS)], shine: 0.35 },
            { mesh: buildRim(vessel), instances: [placeStill(COBALT_COLORS)], shine: 0.45 },
            { mesh: buildHandle(vessel), instances: [placeStill(COBALT_COLORS), placeStill(COBALT_COLORS, -1)], shine: 0.45 },
            ...CHIPS.map(chip => ({ mesh: buildChip(vessel, chip), instances: [placeStill(CHIP_COLORS)], shine: 0 })),
            { mesh: buildMound(vessel), instances: [placeStill(DRESSING_COLORS)], shine: 0, isInSalad: true },
            { mesh: buildRoundedCube(), instances: cubes, shine: 0.08, isInSalad: true },
            { mesh: buildBallMesh(), instances: balls, shine: 0.6, isInSalad: true },
            { mesh: buildBlobMesh(), instances: blobs, shine: 0.7, isInSalad: true },
            { mesh: buildStickMesh(), instances: dill, shine: 0, isInSalad: true }
        ]
    };
}

function getFallDelay(drop) {
    return drop * 1.1 + 0.15;
}

// A part of the basin: it doesn't fall. side: -1 turns it to the opposite side of the basin.
function placeStill(colors, side = 1) {
    return { basis: [[side, 0, 0], [0, side, 0], [0, 0, 1]], position: [0, 0, 0], colors, delay: -FALL_SECONDS };
}

/* ---------- pieces ---------- */

// A cube, and the skin on one of its faces if the ingredient has one.
function buildCubes(piece, { rotation, colors, delay }, vessel, random) {
    const { ingredient } = piece;
    const half = PIECE_SIDE / 2;
    const size = [half * (0.86 + random() * 0.24), half * (0.86 + random() * 0.24), half * (0.8 + random() * 0.2)];
    const basis = getAxes(size).map(axis => rotate(axis, rotation));
    const position = keepInside([piece.x, piece.y, piece.z], basis, vessel);
    const cube = { ingredient: ingredient.name, basis, position, colors, delay };
    if (!ingredient.skin)
        return [cube];

    const [outward, ...sides] = basis;
    const skin = {
        basis: [scale(outward, 0.11), ...sides.map(side => scale(side, 1.03))],
        position: add(position, scale(outward, 0.93)),
        colors: ingredient.skin,
        delay
    };
    return [cube, skin];
}

function buildBall({ x, y, z, ingredient }, { colors, delay }, vessel) {
    const radius = PIECE_SIDE * ingredient.radius;
    const basis = getAxes([radius, radius, radius]);
    return { ingredient: ingredient.name, basis, position: keepInside([x, y, z], basis, vessel), colors, delay };
}

// A spoonful of mayonnaise: it lies along the slope of the mound.
function buildBlob({ x, y, z, ingredient }, { rotation, colors, delay }, vessel) {
    const steepness = 2 * MOUND_RATIO / vessel.radius;
    const up = normalize([x * steepness, y * steepness, 1]);
    const heading = [Math.cos(rotation[2]), Math.sin(rotation[2]), 0];
    const along = normalize(add(heading, scale(up, -dot(heading, up))));
    const basis = [scale(along, 13.5), scale(cross(up, along), 10.5), scale(up, 7)];
    const position = keepInside([x, y, z + 3], basis, vessel);
    return { ingredient: ingredient.name, basis, position, colors, delay };
}

// Moves a piece towards the middle until its whole box is inside the wall.
function keepInside([x, y, z], basis, vessel) {
    const distance = Math.hypot(x, y);
    const outward = [x / distance, y / distance, 0];
    const reach = basis.reduce((sum, axis) => sum + Math.abs(dot(axis, outward)), 0);
    const lowest = z - basis.reduce((sum, axis) => sum + Math.abs(axis[2]), 0);
    const level = Math.min(1, Math.max(0, -lowest / vessel.depth));
    const limit = getWallRadius(vessel, level) - vessel.rimWidth / 2 - reach;
    const shift = Math.min(1, limit / distance);
    return [x * shift, y * shift, z];
}

/* ---------- dill ---------- */

function buildDillCrumb({ x, y, z }, delay, random) {
    const angle = random() * Math.PI;
    const reach = [Math.cos(angle) * 4, Math.sin(angle) * 4, 0];
    const middle = [x, y, z + PIECE_SIDE * 0.6];
    return buildStick(add(middle, scale(reach, -1)), add(middle, reach), 1, '#3F7F2F', delay);
}

// The two sprigs of the drawing, laid over the top of the mound. They are longer, because lying down shortens them.
function buildDillSprigs(vessel, random) {
    const length = (30 + vessel.radius * 0.26) * 1.35;
    const tilt = (random() - 0.5) * 0.2;
    return [
        ...buildDillSprig(vessel, growDillSprig(length * 0.5, 10, -2.72 + tilt, length), '#34702A', 0),
        ...buildDillSprig(vessel, growDillSprig(-length * 0.12, 14, -0.62 + tilt, length * 0.72), '#4C9138', 2.5)
    ];
}

function buildDillSprig(vessel, { stem, needles }, color, lift) {
    const layDown = ([x, y]) =>
        [x, -y, getMoundHeight(vessel, Math.hypot(x, y) / vessel.radius) + DILL_HEIGHT + lift];
    const buildSticks = (line, radius) => line.slice(1).map((point, i) =>
        buildStick(layDown(line[i]), layDown(point), radius, color, getFallDelay(1.2)));

    return [...buildSticks(stem, 1.4), ...needles.flatMap(needle => buildSticks(needle, 0.75))];
}

function buildStick(from, to, radius, color, delay) {
    const half = scale(add(to, scale(from, -1)), 0.5);
    const side = normalize(cross(half, Math.abs(half[2]) > Math.abs(half[0]) ? [1, 0, 0] : [0, 0, 1]));
    return {
        basis: [scale(side, radius), scale(normalize(cross(half, side)), radius), half],
        position: add(from, half),
        colors: [mix(color, '#FFFFFF', 0.22), color, mix(color, '#000000', 0.4)],
        delay
    };
}

/* ---------- meshes ---------- */

// Bends a grid into a surface. getPoint(u, v) gives the point for u and v between 0 and 1.
// Seen from outside, u must grow anticlockwise and v upwards, or the normals point inwards.
function buildSurface(columns, rows, getPoint) {
    const mesh = { positions: [], normals: [], indices: [] };
    const step = 0.001;
    for (let row = 0; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) {
            const u = column / columns;
            mesh.positions.push(...getPoint(u, row / rows));

            // at a pole every u is the same point, so the slope is measured just beside it.
            const v = Math.min(1 - 2 * step, Math.max(2 * step, row / rows));
            const alongU = add(getPoint(u + step, v), scale(getPoint(u - step, v), -1));
            const alongV = add(getPoint(u, v + step), scale(getPoint(u, v - step), -1));
            mesh.normals.push(...normalize(cross(alongU, alongV)));
        }
    }
    addGridIndices(mesh.indices, 0, columns, rows);
    return mesh;
}

function addGridIndices(indices, first, columns, rows) {
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            const corner = first + row * (columns + 1) + column;
            const above = corner + columns + 1;
            indices.push(corner, corner + 1, above, corner + 1, above + 1, above);
        }
    }
}

// A cube from -1 to 1 with rounded edges, so that they catch the light.
function buildRoundedCube() {
    const mesh = { positions: [], normals: [], indices: [] };
    const flat = 1 - CUBE_ROUNDING;
    const stops = [-1, -1 + CUBE_ROUNDING * 0.4, -flat, flat, 1 - CUBE_ROUNDING * 0.4, 1];

    for (let axis = 0; axis < 3; axis++) {
        for (const side of [-1, 1]) {
            addGridIndices(mesh.indices, mesh.positions.length / 3, stops.length - 1, stops.length - 1);
            for (const v of stops) {
                for (const u of stops) {
                    const corner = [];
                    corner[axis] = side;
                    corner[(axis + 1) % 3] = u * side;
                    corner[(axis + 2) % 3] = v;

                    const centre = corner.map(value => Math.min(flat, Math.max(-flat, value)));
                    const normal = normalize(add(corner, scale(centre, -1)));
                    mesh.normals.push(...normal);
                    mesh.positions.push(...add(centre, scale(normal, CUBE_ROUNDING)));
                }
            }
        }
    }
    return mesh;
}

function buildBallMesh() {
    return buildSurface(20, 12, (u, v) => getSpherePoint(u, v, 1));
}

function buildBlobMesh() {
    return buildSurface(24, 14, (u, v) => {
        const turn = u * 2 * Math.PI;
        const bumps = 0.09 * Math.sin(3 * turn + 1) + 0.06 * Math.sin(2 * turn);
        return getSpherePoint(u, v, 0.86 + bumps * Math.sin(v * Math.PI));
    });
}

function getSpherePoint(u, v, radius) {
    const turn = u * 2 * Math.PI;
    const ring = radius * Math.sin(v * Math.PI);
    return [ring * Math.cos(turn), ring * Math.sin(turn), -radius * Math.cos(v * Math.PI)];
}

function buildStickMesh() {
    return buildSurface(6, 1, (u, v) => [Math.cos(u * 2 * Math.PI), Math.sin(u * 2 * Math.PI), v * 2 - 1]);
}

// The dressing lies lower than in the drawing. There every piece is painted over it, here it would bury them.
function buildMound(vessel) {
    return buildSurface(64, 20, (u, v) => {
        const distance = 0.96 * (1 - v);
        const radius = distance * vessel.radius;
        const height = getMoundHeight(vessel, distance) - PIECE_SIDE * 0.6;
        return [radius * Math.cos(u * 2 * Math.PI), radius * Math.sin(u * 2 * Math.PI), height];
    });
}

function buildWall(vessel) {
    return buildSurface(96, 20, (u, v) => getSolidWallPoint(vessel, u * 2 * Math.PI, 1 - v));
}

// The same wall as getWallPoint in salad.js, in 3D. angle: 0 faces the viewer, 90° is the right side.
function getSolidWallPoint(vessel, angle, level) {
    const radius = getWallRadius(vessel, level);
    return [radius * Math.sin(angle), -radius * Math.cos(angle), -level * vessel.depth];
}

function buildRim(vessel) {
    const width = vessel.rimWidth / 2;
    return buildTube(96, width, v => [vessel.radius * Math.cos(v * 2 * Math.PI), vessel.radius * Math.sin(v * 2 * Math.PI), 0]);
}

function buildHandle(vessel) {
    return buildTube(28, 4, v => {
        const bulge = Math.max(0, Math.sin(v * Math.PI)) ** 0.6;
        return [vessel.radius - 4 + bulge * 30, -27 * Math.cos(v * Math.PI), -15];
    });
}

// A round tube along a flat curve. getCentre(v) must stay at one height.
function buildTube(rows, radius, getCentre) {
    return buildSurface(12, rows, (u, v) => {
        const ahead = normalize(add(getCentre(v + 0.0001), scale(getCentre(v - 0.0001), -1)));
        const up = [0, 0, 1];
        const turn = u * 2 * Math.PI;
        const offset = add(scale(cross(up, ahead), Math.cos(turn)), scale(up, Math.sin(turn)));
        return add(getCentre(v), scale(offset, radius));
    });
}

// A patch with seven uneven corners, just outside the wall.
function buildChip(vessel, { angle, level, size }) {
    const random = createRandom(`chip${angle}`);
    const corners = Array.from({ length: 7 }, () => size * (0.7 + random() * 0.5));

    return buildSurface(28, 4, (u, v) => {
        const place = (u + 1) % 1 * corners.length;
        const corner = Math.floor(place);
        const edge = corners[corner] + (corners[(corner + 1) % corners.length] - corners[corner]) * (place - corner);
        const reach = edge * (1 - v);
        const point = getSolidWallPoint(vessel,
            angle + reach * Math.cos(u * 2 * Math.PI) / vessel.radius,
            level + reach * Math.sin(u * 2 * Math.PI) / vessel.depth * -0.9);
        return add(point, scale(normalize([point[0], point[1], -60]), 0.6));
    });
}

// The shadow stays in place while the basin turns, as the light does.
function buildTableShadow(vessel) {
    const radius = vessel.baseRadius * 1.16;
    return buildSurface(64, 1, (u, v) => [
        14 + radius * (1 - v) * Math.cos(u * 2 * Math.PI),
        vessel.baseRadius * 0.1 + radius * (1 - v) * Math.sin(u * 2 * Math.PI),
        -vessel.depth
    ]);
}

/* ---------- the view ---------- */

// yaw: how far the salad is turned. tilt: how high the viewer looks from. spin: how fast it turns, per second.
function getStartView() {
    return { yaw: 0, tilt: CAMERA_TILT, spin: 0 };
}

// The salad turns while the pieces fall, and stops at the start view.
function getOpeningView() {
    return { ...getStartView(), yaw: -OPENING_SPIN / SPIN_FRICTION, spin: OPENING_SPIN };
}

// Follows the hand: the near side of the rim moves as far as the hand does. The distances are in drawing units.
function turnView(view, distanceX, distanceY) {
    const tilt = view.tilt + distanceY / VESSELS.basin.radius;
    return {
        yaw: view.yaw + distanceX / VESSELS.basin.radius,
        tilt: Math.min(MAX_TILT, Math.max(MIN_TILT, tilt)),
        spin: 0
    };
}

// Lets the salad turn on by itself. Friction slows it down.
function spinView(view, seconds) {
    const remaining = Math.exp(-SPIN_FRICTION * seconds);
    const spin = view.spin * remaining;
    return {
        ...view,
        yaw: view.yaw + view.spin * (1 - remaining) / SPIN_FRICTION,
        spin: Math.abs(spin) < SLOWEST_SPIN ? 0 : spin
    };
}

// How high the middle of the rim is on the picture, so that the lowest point of the basin stays on the table.
function getStandingRimY(vessel, tilt) {
    let lowest = 0;
    for (let level = 0; level <= 1; level += 0.125)
        lowest = Math.max(lowest, level * vessel.depth * Math.cos(tilt) + getWallRadius(vessel, level) * Math.sin(tilt));
    return TABLE_Y - lowest;
}

/* ---------- vectors ---------- */

function getAxes([x, y, z]) {
    return [[x, 0, 0], [0, y, 0], [0, 0, z]];
}

function add(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(vector, factor) {
    return vector.map(value => value * factor);
}

function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(vector) {
    return scale(vector, 1 / Math.hypot(...vector));
}
