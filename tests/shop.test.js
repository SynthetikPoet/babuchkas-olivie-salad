// The site uses plain <script> tags so that index.html opens without a server.
// The tests load the same files, in the same order, into one shared context.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const shop = vm.createContext({});
for (const file of ['recipes.js', 'salad.js', 'model.js', 'renderer.js', 'cart.js', 'order.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8'), shop);
}
const { recipes, sizes, ingredients } = vm.runInContext(
    '({ recipes: RECIPES, sizes: SIZES, ingredients: INGREDIENTS })', shop);

// objects made in the other context have another prototype, so compare plain copies.
const plain = value => JSON.parse(JSON.stringify(value));

const VALID_ORDER = { name: 'Надя', phone: '+7 900 000-00-00', address: '3-я улица Строителей, 25', date: '2026-12-31' };

test('every recipe has a price for every size and only known ingredients', () => {
    for (const recipe of recipes) {
        for (const size of sizes) {
            assert.ok(recipe.prices[size.id] > 0, `${recipe.id} ${size.id}`);
        }
        for (const ingredientId of Object.keys(recipe.ingredients)) {
            assert.ok(ingredients[ingredientId], `${recipe.id} ${ingredientId}`);
        }
    }
});

test('every salad can be drawn in every size, the same way each time', () => {
    for (const recipe of recipes) {
        for (const size of sizes) {
            const drawing = shop.drawSalad(recipe, size.id);
            assert.match(drawing, /^<svg/);
            assert.doesNotMatch(drawing, /NaN|undefined/);
            assert.equal(drawing, shop.drawSalad(recipe, size.id));
        }
    }
});

/* ---------- the 3D salad ---------- */

const buildClassic = () => shop.buildSaladModel(recipes.find(recipe => recipe.id === 'classic'));

// Every vertex of an instance, where it ends up in the model.
const getVertices = (mesh, { basis, position }) => {
    const vertices = [];
    for (let i = 0; i < mesh.positions.length; i += 3) {
        const [a, b, c] = mesh.positions.slice(i, i + 3);
        vertices.push(position.map((start, axis) => start + a * basis[0][axis] + b * basis[1][axis] + c * basis[2][axis]));
    }
    return vertices;
};

test('the 3D salad holds as many pieces of each ingredient as the drawing', () => {
    const classic = recipes.find(recipe => recipe.id === 'classic');
    const expected = {};
    for (const { ingredient } of shop.placePieces(classic, vm.runInContext('VESSELS.basin', shop), shop.createRandom('classicbasin')))
        expected[ingredient.name] = (expected[ingredient.name] || 0) + 1;

    const actual = {};
    for (const { instances } of buildClassic().parts)
        for (const { ingredient } of instances)
            if (ingredient)
                actual[ingredient] = (actual[ingredient] || 0) + 1;

    assert.ok(Object.keys(expected).length === 7);
    assert.deepEqual(actual, expected);
});

test('the 3D salad is the same each time', () => {
    assert.deepEqual(plain(buildClassic()), plain(buildClassic()));
});

test('the 3D salad has only finite numbers and outward normals of length 1', () => {
    for (const { mesh, instances } of buildClassic().parts) {
        assert.ok(instances.length > 0);
        assert.ok(mesh.positions.every(Number.isFinite));
        assert.ok(mesh.indices.every(index => index < mesh.positions.length / 3));
        for (let i = 0; i < mesh.normals.length; i += 3)
            assert.ok(Math.abs(Math.hypot(...mesh.normals.slice(i, i + 3)) - 1) < 1e-6);
        for (const { basis, position } of instances)
            assert.ok([...basis.flat(), ...position].every(Number.isFinite));
    }
    const cube = shop.buildRoundedCube();
    for (let i = 0; i < cube.positions.length; i += 3)
        assert.ok(shop.dot(cube.positions.slice(i, i + 3), cube.normals.slice(i, i + 3)) > 0);
});

test('no piece pokes out through the side of the basin', () => {
    const basin = vm.runInContext('VESSELS.basin', shop);
    for (const { mesh, instances } of buildClassic().parts) {
        for (const instance of instances.filter(({ ingredient }) => ingredient)) {
            for (const [x, y, z] of getVertices(mesh, instance)) {
                if (z < 0)
                    assert.ok(Math.hypot(x, y) < shop.getWallRadius(basin, -z / basin.depth), `${instance.ingredient} at ${x}, ${y}, ${z}`);
            }
        }
    }
});

test('dragging turns the salad with the hand and never shows it from below', () => {
    const start = shop.getStartView();
    const radius = vm.runInContext('VESSELS.basin.radius', shop);

    // the point of the rim nearest to the viewer moves as far as the hand does.
    assert.ok(Math.abs(shop.turnView(start, 10, 0).yaw - start.yaw - 10 / radius) < 1e-9);
    assert.ok(shop.turnView(start, 0, 10).tilt > start.tilt);

    const fromAbove = shop.turnView(start, 0, 1e6).tilt;
    const fromTheSide = shop.turnView(start, 0, -1e6).tilt;
    assert.ok(fromAbove < Math.PI / 2 && fromTheSide > 0);
});

test('the basin stands on the table from every angle, and starts where the drawing stands', () => {
    const basin = vm.runInContext('VESSELS.basin', shop);
    const tableY = vm.runInContext('TABLE_Y', shop);
    const start = shop.getStartView();
    assert.ok(Math.abs(shop.getStandingRimY(basin, start.tilt) - shop.getRimY(basin)) < 0.1);

    for (const dragY of [-1e6, -20, 0, 20, 1e6]) {
        const { tilt } = shop.turnView(start, 0, dragY);
        const rimY = shop.getStandingRimY(basin, tilt);
        const lowestPoint = Math.max(...[0, 0.25, 0.5, 0.75, 1].map(level =>
            rimY + level * basin.depth * Math.cos(tilt) + shop.getWallRadius(basin, level) * Math.sin(tilt)));
        assert.ok(Math.abs(lowestPoint - tableY) < 1, `${lowestPoint} at tilt ${tilt}`);
    }
});

test('a spin slows down to a stop, equally far at any frame rate', () => {
    const spinFor = (view, frames) => {
        for (let i = 0; i < frames; i++)
            view = shop.spinView(view, 4 / frames);
        return view;
    };
    const start = { yaw: 0, tilt: 0.5, spin: 3 };
    const slow = spinFor(start, 40);
    const fast = spinFor(start, 480);

    assert.ok(slow.yaw > 0.5);
    assert.ok(Math.abs(slow.yaw - fast.yaw) < 0.02);
    assert.equal(slow.spin, 0);
    assert.equal(fast.spin, 0);
});

test('the first spin ends where the drawing was', () => {
    let view = shop.getOpeningView();
    for (let i = 0; i < 600; i++)
        view = shop.spinView(view, 1 / 60);

    assert.equal(view.spin, 0);
    assert.ok(Math.abs(view.yaw - shop.getStartView().yaw) < 0.02);
    assert.equal(view.tilt, vm.runInContext('CAMERA_TILT', shop));
});

/* ---------- cart and order ---------- */

test('changeQuantity adds, removes, and leaves the original cart alone', () => {
    const empty = {};
    const one = shop.changeQuantity(empty, 'classic:bowl', 1);
    const two = shop.changeQuantity(one, 'classic:bowl', 1);

    assert.deepEqual(plain(empty), {});
    assert.deepEqual(plain(two), { 'classic:bowl': 2 });
    assert.deepEqual(plain(shop.changeQuantity(one, 'classic:bowl', -1)), {});
});

test('the total and the count cover every line', () => {
    const cart = { 'classic:bowl': 2, 'lean:portion': 1 };

    assert.equal(shop.getCartTotal(cart), 2 * 890 + 290);
    assert.equal(shop.countItems(cart), 3);
});

test('parseCart drops whatever the shop does not sell', () => {
    const saved = JSON.stringify({ 'classic:bowl': 1, 'herring:bowl': 4, 'classic:bucket': 1, 'lean:bowl': -2, 'crab:bowl': 'x' });

    assert.deepEqual(plain(shop.parseCart(saved)), { 'classic:bowl': 1 });
    for (const broken of [null, '', '{', '[]', 'null', '7']) {
        assert.deepEqual(plain(shop.parseCart(broken)), {});
    }
});

test('delivery defaults to December 31 only while that day is still ahead', () => {
    assert.equal(shop.getDefaultDeliveryDate(new Date(2026, 11, 14)), '2026-12-31');
    assert.equal(shop.getDefaultDeliveryDate(new Date(2026, 11, 31)), '');
    assert.equal(shop.getDefaultDeliveryDate(new Date(2027, 5, 1)), '');
});

test('the earliest delivery is tomorrow, across the end of the year', () => {
    assert.equal(shop.getEarliestDeliveryDate(new Date(2026, 11, 31, 23, 30)), '2027-01-01');
});

test('findOrderErrors accepts a complete order', () => {
    assert.deepEqual(plain(shop.findOrderErrors(VALID_ORDER, '2026-12-15')), {});
});

test('findOrderErrors names each field that needs fixing', () => {
    const badOrders = [
        ['name', { name: '   ' }],
        ['phone', { phone: '12-34' }],
        ['address', { address: '' }],
        ['date', { date: '' }],
        ['date', { date: '2026-12-14' }]
    ];
    for (const [field, change] of badOrders) {
        const errors = shop.findOrderErrors({ ...VALID_ORDER, ...change }, '2026-12-15');
        assert.deepEqual(Object.keys(errors), [field]);
    }
});
