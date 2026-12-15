// The site uses plain <script> tags so that index.html opens without a server.
// The tests load the same files, in the same order, into one shared context.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const shop = vm.createContext({});
for (const file of ['recipes.js', 'salad.js', 'cart.js', 'order.js']) {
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
