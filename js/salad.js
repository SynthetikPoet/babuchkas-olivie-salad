// Draws a bowl of Olivier as an SVG string.
//
// Every piece is a small solid placed on a mound in 3D: x goes right, y goes away from the viewer,
// z goes up. One camera projects them all, and they are painted from the farthest to the nearest.
// Pieces keep the same size in every vessel, so a bigger order really looks bigger.

const CAMERA_TILT = 33 * Math.PI / 180;
const TILT_SIN = Math.sin(CAMERA_TILT);
const TILT_COS = Math.cos(CAMERA_TILT);
const TO_CAMERA = [0, -TILT_COS, TILT_SIN];
const LIGHT = [-0.48, -0.36, 0.8];

const VIEW_WIDTH = 440;
const VIEW_HEIGHT = 320;
const VIEW_TOP = 60;
const CENTER_X = VIEW_WIDTH / 2;
const TABLE_Y = 350;

const PIECE_SIDE = 21;
const PIECE_SPACING = PIECE_SIDE * 0.9;
const MOUND_RATIO = 0.46;

const COBALT = '#2347A5';
const GOLD = '#D9A441';

const VESSELS = {
    portion: { radius: 86, baseRadius: 42, depth: 66, drawBody: drawPorcelain, rimColor: COBALT, rimWidth: 4 },
    bowl: { radius: 126, baseRadius: 64, depth: 96, drawBody: drawCrystal, rimColor: '#F4FBFC', rimWidth: 6 },
    basin: { radius: 170, baseRadius: 122, depth: 98, drawBody: drawEnamel, rimColor: COBALT, rimWidth: 8 }
};

// Colours go [lit, base, shaded]. `skin` colours some faces of the cube, `alternative` a part of the cubes.
const INGREDIENTS = {
    potato: { name: 'картофель', draw: drawCube, colors: ['#FCF0B8', '#F1DA8C', '#CDAA58'] },
    carrot: { name: 'морковь', draw: drawCube, colors: ['#FFA248', '#F27C1D', '#C2560C'] },
    sausage: { name: '«Докторская»', draw: drawCube, colors: ['#FBC1BA', '#EF9A95', '#C96A69'] },
    egg: {
        name: 'яйцо',
        draw: drawCube,
        colors: ['#FFFFFF', '#F6F3EA', '#CDC9BA'],
        alternative: ['#FFDB63', '#F6BB31', '#C78A16']
    },
    chicken: { name: 'курица', draw: drawCube, colors: ['#FFF0DA', '#F0D7B4', '#C4A479'], stripe: '#DDBE94' },
    crab: { name: 'краб', draw: drawCube, colors: ['#FFFFFF', '#FBEBE3', '#DDBBB0'], skin: ['#F4694F', '#E5452F', '#C23A28'], skinFaces: [2, 5] },
    salmon: { name: 'лосось', draw: drawCube, colors: ['#FFA680', '#F67D54', '#C6532E'], stripe: '#FFD2BC' },
    tongue: { name: 'язык', draw: drawCube, colors: ['#DDA596', '#C18375', '#8C554B'] },
    pickle: { name: 'солёный огурец', draw: drawCube, colors: ['#C0CB62', '#97AA3C', '#637822'], skin: ['#6C8A33', '#4F6E22', '#374F17'], skinFaces: [2] },
    cucumber: { name: 'свежий огурец', draw: drawCube, colors: ['#E8F5C2', '#CDE396', '#97B65C'], skin: ['#57A24A', '#3B8636', '#276026'], skinFaces: [2] },
    pea: { name: 'горошек', draw: drawBall, colors: ['#CDEB7C', '#8CC03A', '#57851F'], radius: 0.5 },
    caper: { name: 'каперсы', draw: drawBall, colors: ['#9DAB55', '#67782F', '#414E1B'], radius: 0.4 },
    crayfish: { name: 'раковые шейки', draw: drawCrayfishTail, colors: ['#FFC3A3', '#EE6A3F', '#BC4322'] },
    mushroom: { name: 'шампиньоны', draw: drawMushroom, colors: ['#FBF2E2', '#DCC6A3', '#9A7B57'] },
    mayonnaise: { name: 'майонез', draw: drawMayonnaise, colors: ['#FFFFFF', '#FFF7DF', '#E4D3A0'] },
    leanMayonnaise: { name: 'постный майонез', draw: drawMayonnaise, colors: ['#FFFFFF', '#FFF7DF', '#E4D3A0'] }
};

const CUBE_FACES = [
    { normal: [0, 0, 1], corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
    { normal: [0, 0, -1], corners: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]] },
    { normal: [1, 0, 0], corners: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
    { normal: [-1, 0, 0], corners: [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]] },
    { normal: [0, 1, 0], corners: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]] },
    { normal: [0, -1, 0], corners: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }
];

/* ---------- public functions ---------- */

// The same recipe and size always give the same picture: the random numbers start from a fixed seed.
function drawSalad(recipe, sizeId) {
    const vessel = VESSELS[sizeId];
    const random = createRandom(recipe.id + sizeId);
    const rimY = getRimY(vessel);
    const rim = `rx="${vessel.radius}" ry="${round(vessel.radius * TILT_SIN)}"`;

    return `<svg class="salad" viewBox="0 ${VIEW_TOP} ${VIEW_WIDTH} ${VIEW_HEIGHT}" aria-hidden="true" focusable="false">`
        + drawShadow(vessel)
        + `<ellipse cx="${CENTER_X}" cy="${rimY}" ${rim} fill="#D5DDE3" stroke="${vessel.rimColor}" stroke-width="${vessel.rimWidth}"/>`
        + drawMound(vessel)
        + drawPieces(recipe, vessel, random)
        + drawDill(vessel, random)
        + vessel.drawBody(vessel, recipe, random)
        + `<path d="${toPath(getRimFront(vessel))}" fill="none" stroke="${vessel.rimColor}" stroke-width="${vessel.rimWidth}"/>`
        + '</svg>';
}

// One piece on its own, for the ingredient list.
function drawIngredient(ingredientId) {
    const ingredient = INGREDIENTS[ingredientId];
    const rotation = [0, 0, -Math.PI / 4];
    const piece = ingredient.draw(ingredient, { x: 14, y: 14, rotation, colors: ingredient.colors, random: createRandom(ingredientId) });
    return `<svg class="piece-icon" viewBox="-3 -3 34 34" aria-hidden="true" focusable="false">${piece}</svg>`;
}

/* ---------- the mound ---------- */

function getMoundHeight(vessel, distance) {
    return vessel.radius * MOUND_RATIO * (1 - distance * distance) - PIECE_SIDE * 0.4;
}

// Dressing under the pieces: it fills the gaps between them.
function drawMound(vessel) {
    let layers = '';
    for (let distance = 0.96; distance > 0; distance -= 0.08) {
        const radius = vessel.radius * distance;
        const y = getRimY(vessel) - getMoundHeight(vessel, distance) * TILT_COS;
        layers += `<ellipse cx="${CENTER_X}" cy="${round(y)}" rx="${round(radius)}" ry="${round(radius * TILT_SIN)}"/>`;
    }
    return `<g fill="#DCC68C">${layers}</g>`;
}

function drawPieces(recipe, vessel, random) {
    return placePieces(recipe, vessel, random).map(piece => drawPlacedPiece(piece, vessel, random)).join('');
}

// Where each piece lies on the mound, from the farthest to the nearest.
function placePieces(recipe, vessel, random) {
    const usableRadius = vessel.radius - PIECE_SIDE * 0.55;
    const reach = Math.ceil(usableRadius / PIECE_SPACING) + 1;
    const pieces = [];

    for (let row = -reach; row <= reach; row++) {
        for (let column = -reach; column <= reach; column++) {
            const rowShift = row % 2 === 0 ? 0 : 0.5;
            const x = (column + rowShift + (random() - 0.5) * 0.5) * PIECE_SPACING;
            const y = (row + (random() - 0.5) * 0.5) * PIECE_SPACING * 0.87;
            const distance = Math.hypot(x, y) / usableRadius;
            if (distance > 1)
                continue;

            const z = getMoundHeight(vessel, distance) + (random() - 0.4) * PIECE_SIDE * 0.6;
            pieces.push({ x, y, z, ingredient: pickIngredient(recipe, random) });
        }
    }

    const nearness = piece => piece.y * TO_CAMERA[1] + piece.z * TO_CAMERA[2];
    return pieces.sort((a, b) => nearness(a) - nearness(b));
}

function drawPlacedPiece({ x, y, z, ingredient }, vessel, random) {
    const screenX = CENTER_X + x;
    const screenY = getRimY(vessel) - y * TILT_SIN - z * TILT_COS;
    const rotation = [(random() - 0.5) * 1.3, (random() - 0.5) * 1.3, random() * Math.PI];
    const colors = ingredient.alternative && random() < 0.42 ? ingredient.alternative : ingredient.colors;

    // --drop orders the hero animation: the bottom of the mound lands first.
    const drop = round(z / (vessel.radius * MOUND_RATIO) * 0.75 + random() * 0.25);
    let drawing = ingredient.draw(ingredient, { x: screenX, y: screenY, rotation, colors, random });
    if (random() < 0.13)
        drawing += drawDillCrumb(screenX, screenY, random);

    return `<g class="piece" style="--drop:${drop}">${drawing}</g>`;
}

function pickIngredient(recipe, random) {
    const shares = Object.entries(recipe.ingredients);
    const total = shares.reduce((sum, [, share]) => sum + share, 0);
    let rest = random() * total;
    for (const [ingredientId, share] of shares) {
        rest -= share;
        if (rest < 0)
            return INGREDIENTS[ingredientId];
    }
}

/* ---------- pieces ---------- */

function drawCube(ingredient, { x, y, rotation, colors, random }) {
    const half = PIECE_SIDE / 2;
    const size = [half * (0.86 + random() * 0.24), half * (0.86 + random() * 0.24), half * (0.8 + random() * 0.2)];

    return CUBE_FACES.map((face, index) => {
        const normal = rotate(face.normal, rotation);
        if (dot(normal, TO_CAMERA) <= 0)
            return '';

        const corners = face.corners.map(corner => {
            const [cornerX, cornerY, cornerZ] = rotate(corner.map((side, axis) => side * size[axis]), rotation);
            return [x + cornerX, y - cornerY * TILT_SIN - cornerZ * TILT_COS];
        });
        const hasSkin = ingredient.skin && ingredient.skinFaces.includes(index);
        const color = shade(hasSkin ? ingredient.skin : colors, dot(normal, LIGHT));

        // the stroke has the fill's colour: it only rounds the corners.
        return `<path d="${toPath(corners)}Z" fill="${color}" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>`
            + (ingredient.stripe ? drawStripes(corners, ingredient.stripe) : '');
    }).join('');
}

function drawStripes(corners, color) {
    const [a, b, c, d] = corners;
    const lines = [0.3, 0.68].map(t => toPath([interpolate(a, b, t), interpolate(d, c, t)])).join('');
    return `<path d="${lines}" stroke="${color}" stroke-width="1.7" stroke-linecap="round"/>`;
}

function drawBall(ingredient, { x, y, colors }) {
    const radius = PIECE_SIDE * ingredient.radius;
    const [lit, base, shaded] = colors;
    return circle(x, y, radius, shaded)
        + circle(x - radius * 0.1, y - radius * 0.13, radius * 0.86, base)
        + circle(x - radius * 0.32, y - radius * 0.38, radius * 0.3, lit);
}

function drawCrayfishTail(ingredient, { x, y, rotation, colors }) {
    const [lit, base, shaded] = colors;
    const turn = round(rotation[2] * 180 / Math.PI);
    const curl = 'M-10 5C-11 -9 9 -12 11 3';
    return `<g transform="translate(${round(x)} ${round(y)}) rotate(${turn})" fill="none" stroke-linecap="round">`
        + `<path d="${curl}" stroke="${shaded}" stroke-width="13"/>`
        + `<path d="${curl}" stroke="${base}" stroke-width="10.5"/>`
        + `<path d="${curl}" stroke="${lit}" stroke-width="10" stroke-linecap="butt" stroke-dasharray="2 4.5"/>`
        + '</g>';
}

function drawMushroom(ingredient, { x, y, rotation, colors }) {
    const [lit, base, shaded] = colors;
    const turn = round((rotation[2] - Math.PI / 2) * 60);
    const slice = 'M-12 1C-12 -14 12 -14 12 1C12 5 6 4 4 3L4.5 11C4 13.5 -4 13.5 -4.5 11L-4 3C-6 4 -12 5 -12 1Z';
    return `<g transform="translate(${round(x)} ${round(y)}) rotate(${turn})">`
        + `<path d="${slice}" transform="translate(1.6 2.2)" fill="${shaded}"/>`
        + `<path d="${slice}" fill="${lit}" stroke="${base}" stroke-width="1.4"/>`
        + `<path d="M-8.5 1C-6 -3 6 -3 8.5 1" fill="none" stroke="${shaded}" stroke-width="2.6" stroke-linecap="round"/>`
        + '</g>';
}

function drawMayonnaise(ingredient, { x, y, rotation, colors }) {
    const [lit, base, shaded] = colors;
    const turn = round((rotation[2] - Math.PI / 2) * 25);
    const drop = 'M-13 1C-14 -7 -5 -8 0 -7C6 -9 14 -6 13 1C13 7 6 6 2 8C-4 10 -12 8 -13 1Z';
    return `<g transform="translate(${round(x)} ${round(y)}) rotate(${turn})">`
        + `<path d="${drop}" transform="translate(0 2.2)" fill="${shaded}"/>`
        + `<path d="${drop}" fill="${base}"/>`
        + `<path d="M-8 -2C-6 -5 -2 -5 1 -4.5" fill="none" stroke="${lit}" stroke-width="2.4" stroke-linecap="round"/>`
        + '</g>';
}

/* ---------- dill ---------- */

function drawDillCrumb(x, y, random) {
    const angle = random() * Math.PI;
    const dx = Math.cos(angle) * 4;
    const dy = Math.sin(angle) * 4;
    return `<path d="${toPath([[x - dx, y - dy - 5], [x + dx, y + dy - 5]])}" stroke="#3F7F2F" stroke-width="2" stroke-linecap="round"/>`;
}

// Two long sprigs lying across the top. A fan of short ones looks like another plant.
function drawDill(vessel, random) {
    const topY = getRimY(vessel) - getMoundHeight(vessel, 0) * TILT_COS;
    const length = 30 + vessel.radius * 0.26;
    const tilt = (random() - 0.5) * 0.2;
    return `<g class="piece" style="--drop:1.2" fill="none" stroke-linecap="round">`
        + drawDillSprig(CENTER_X + length * 0.5, topY + 10, -2.72 + tilt, length, '#34702A')
        + drawDillSprig(CENTER_X - length * 0.12, topY + 14, -0.62 + tilt, length * 0.72, '#4C9138')
        + '</g>';
}

function drawDillSprig(x, y, angle, length, color) {
    const { stem, needles } = growDillSprig(x, y, angle, length);
    return `<path d="${toPath(stem)}" stroke="${color}" stroke-width="2.4"/><path d="${needles.map(toPath).join('')}" stroke="${color}" stroke-width="1.3"/>`;
}

function growDillSprig(x, y, angle, length) {
    const bend = 0.5;
    const stem = [[x, y]];
    const needles = [];
    const joints = 9;
    for (let i = 1; i <= joints; i++) {
        const direction = angle + bend * (i / joints - 0.5);
        const joint = moveFrom(stem[i - 1], direction, length / joints);
        stem.push(joint);

        const reach = length * 0.3 * (1.15 - i / joints);
        for (const side of [-1, 1]) {
            if (i < 3)
                continue;
            const middle = moveFrom(joint, direction + side * 0.7, reach * 0.5);
            needles.push(
                [joint, middle, moveFrom(middle, direction + side * 0.35, reach * 0.6)],
                [middle, moveFrom(middle, direction + side * 1.1, reach * 0.4)]);
        }
    }
    return { stem, needles };
}

/* ---------- vessels ---------- */

function getRimY(vessel) {
    return round(TABLE_Y - vessel.baseRadius * TILT_SIN - vessel.depth * TILT_COS);
}

// level: 0 is the rim, 1 the base.
function getWallRadius(vessel, level) {
    return vessel.baseRadius + (vessel.radius - vessel.baseRadius) * Math.cos(level * Math.PI / 2);
}

// A point on the outside wall. angle: 0 faces the viewer, -90° is the left side. level: 0 is the rim, 1 the base.
// Lower down, the wall turns away before 90°, so the angle stops where the viewer stops seeing it.
function getWallPoint(vessel, angle, level) {
    const flare = vessel.radius - vessel.baseRadius;
    const radius = getWallRadius(vessel, level);
    const centerY = getRimY(vessel) + level * vessel.depth * TILT_COS;

    const narrowing = flare * Math.PI / 2 * Math.sin(level * Math.PI / 2);
    const edgeAngle = Math.acos(narrowing * TILT_SIN / (vessel.depth * TILT_COS));
    const visibleAngle = Math.min(edgeAngle, Math.max(-edgeAngle, angle));

    return [CENTER_X + radius * Math.sin(visibleAngle), centerY + radius * TILT_SIN * Math.cos(visibleAngle)];
}

// The part of the wall between two angles, as a closed outline.
function getWallOutline(vessel, fromAngle, toAngle) {
    const steps = 18;
    const outline = [];
    for (let i = 0; i <= steps; i++)
        outline.push(getWallPoint(vessel, fromAngle, i / steps));
    for (let i = 0; i <= steps; i++)
        outline.push(getWallPoint(vessel, fromAngle + (toAngle - fromAngle) * i / steps, 1));
    for (let i = steps; i >= 0; i--)
        outline.push(getWallPoint(vessel, toAngle, i / steps));
    for (let i = steps; i >= 0; i--)
        outline.push(getWallPoint(vessel, fromAngle + (toAngle - fromAngle) * i / steps, 0));
    return outline;
}

function getRimFront(vessel) {
    const points = [];
    for (let i = 0; i <= 36; i++)
        points.push(getWallPoint(vessel, -Math.PI / 2 + Math.PI * i / 36, 0));
    return points;
}

function drawWall(vessel, fromAngle, toAngle, color) {
    return `<path d="${toPath(getWallOutline(vessel, fromAngle, toAngle))}Z" fill="${color}"/>`;
}

function drawShadow(vessel) {
    const radius = vessel.baseRadius;
    return `<ellipse cx="${CENTER_X + 14}" cy="${round(TABLE_Y - radius * TILT_SIN * 0.78)}" rx="${round(radius * 1.16)}" ry="${round(radius * TILT_SIN * 0.86)}" fill="#16351F" opacity=".18"/>`;
}

// The New Year's basin: white enamel, a cobalt rim, and the chips every such basin has.
function drawEnamel(vessel) {
    const rimY = getRimY(vessel);
    const handle = side => {
        const x = CENTER_X + side * (vessel.radius - 1);
        return `<path d="M${x} ${rimY + 10}q${side * 27} -2 ${side * 24} 17q${side * -3} 16 ${side * -31} 15" fill="none" stroke="${COBALT}" stroke-width="8" stroke-linecap="round"/>`;
    };
    const [chipX, chipY] = getWallPoint(vessel, 0.62, 0.02);
    const [smallChipX, smallChipY] = getWallPoint(vessel, -0.5, 0.94);

    return handle(-1) + handle(1)
        + drawWall(vessel, -Math.PI / 2, Math.PI / 2, '#FFFFFF')
        + drawWall(vessel, 0.55, Math.PI / 2, '#E6ECF3')
        + drawWall(vessel, 1.05, Math.PI / 2, '#CDD7E3')
        + drawWall(vessel, -Math.PI / 2, -1.25, '#E6ECF3')
        + `<path d="M${round(chipX)} ${round(chipY)}l9 1 3 7 -6 6 -9 -3 -2 -7z" fill="#2B3038"/>`
        + `<path d="M${round(smallChipX)} ${round(smallChipY)}l7 -2 3 4 -5 4 -6 -1z" fill="#2B3038"/>`;
}

// Cut crystal: each facet picks up a little colour from the salad behind it.
function drawCrystal(vessel, recipe, random) {
    const facets = getLattice(vessel, 9, 3).map(({ center, left, top, right, bottom }) => {
        const tint = pickIngredient(recipe, random).colors[1];
        const facet = (from, to, whiteness) => {
            const color = mix(tint, '#EAF6F8', whiteness);
            return `<path d="${toPath([center, from, to])}Z" fill="${color}" stroke="${color}" stroke-width=".7"/>`;
        };
        return facet(left, top, 0.8) + facet(top, right, 0.5) + facet(right, bottom, 0.22) + facet(bottom, left, 0.6)
            + `<path d="${toPath([left, top, right, bottom])}Z" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linejoin="round"/>`;
    }).join('');

    return drawWall(vessel, -Math.PI / 2, Math.PI / 2, '#DCEBEF') + facets
        + `<path d="${toPath(getWallOutline(vessel, -Math.PI / 2, Math.PI / 2))}Z" fill="none" stroke="#A9C6CF" stroke-width="1.4"/>`;
}

// White porcelain with a cobalt net and a gold dot on every knot.
function drawPorcelain(vessel) {
    const cells = getLattice(vessel, 8, 3);
    const net = cells.map(({ left, top, right, bottom }) => toPath([left, top, right, bottom]) + 'Z').join('');
    const knots = cells.map(({ top }) => circle(top[0], top[1], 2.2, GOLD)).join('');
    return drawWall(vessel, -Math.PI / 2, Math.PI / 2, '#FFFFFF')
        + drawWall(vessel, 0.85, Math.PI / 2, '#E6ECF3')
        + `<path d="${net}" fill="none" stroke="${COBALT}" stroke-width="1.8"/>${knots}`;
}

// Diamonds wrapped around the wall. Those at the edges are cut off by the outline.
function getLattice(vessel, columns, rows) {
    const halfAngle = Math.PI / columns / 2;
    const halfLevel = 1 / rows / 2;
    const wallPoint = (angle, level) => getWallPoint(vessel, angle, Math.min(1, Math.max(0, level)));

    const cells = [];
    for (let row = 0; row <= rows * 2; row++) {
        for (let column = 0; column <= columns; column++) {
            const angle = -Math.PI / 2 + (column * 2 + row % 2) * halfAngle;
            const level = row * halfLevel;
            cells.push({
                center: wallPoint(angle, level),
                left: wallPoint(angle - halfAngle, level),
                top: wallPoint(angle, level - halfLevel),
                right: wallPoint(angle + halfAngle, level),
                bottom: wallPoint(angle, level + halfLevel)
            });
        }
    }
    return cells;
}

/* ---------- geometry, colour and random numbers ---------- */

function rotate([x, y, z], [aroundX, aroundY, aroundZ]) {
    [y, z] = [y * Math.cos(aroundX) - z * Math.sin(aroundX), y * Math.sin(aroundX) + z * Math.cos(aroundX)];
    [x, z] = [x * Math.cos(aroundY) + z * Math.sin(aroundY), z * Math.cos(aroundY) - x * Math.sin(aroundY)];
    [x, y] = [x * Math.cos(aroundZ) - y * Math.sin(aroundZ), x * Math.sin(aroundZ) + y * Math.cos(aroundZ)];
    return [x, y, z];
}

function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function moveFrom([x, y], angle, distance) {
    return [x + Math.cos(angle) * distance, y + Math.sin(angle) * distance];
}

function interpolate(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function shade([lit, base, shaded], brightness) {
    const level = Math.min(1, Math.max(0, (brightness + 0.3) / 1.2));
    return level < 0.5 ? mix(shaded, base, level * 2) : mix(base, lit, level * 2 - 1);
}

function mix(fromHex, toHex, t) {
    const channels = [1, 3, 5].map(i => {
        const from = parseInt(fromHex.slice(i, i + 2), 16);
        const to = parseInt(toHex.slice(i, i + 2), 16);
        return Math.round(from + (to - from) * t).toString(16).padStart(2, '0');
    });
    return '#' + channels.join('');
}

function circle(x, y, radius, color) {
    return `<circle cx="${round(x)}" cy="${round(y)}" r="${round(radius)}" fill="${color}"/>`;
}

function toPath(points) {
    return 'M' + points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L');
}

function round(value) {
    return Math.round(value * 10) / 10;
}

// mulberry32, seeded with a hash of the text. Math.random can't be seeded.
function createRandom(text) {
    let state = 0;
    for (const character of text)
        state = Math.imul(state ^ character.charCodeAt(0), 0x9E3779B1);

    return () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
