# Olivie

A demo shop that sells Olivier salad («Оливье»). One page, in Russian, in plain HTML, CSS and JavaScript: no build step and no dependencies.

## Commands

- Run: `open index.html`
- Test: `node --test`

Run the tests after every change in `js/`. After a visual change, also look at the page at 1440, 768 and 390 px wide.

## Where things are

- `js/recipes.js`: recipes, ingredient shares, sizes, prices. To add a salad, add an entry here; the menu and the drawing follow.
- `js/salad.js`: draws the salads. A new ingredient needs an entry in `INGREDIENTS`.
- `js/model.js`: the big salad of the home page as a 3D model, and how it turns. It reuses the recipe, places and colours of `js/salad.js`. Only cubes, balls and mayonnaise have a 3D shape so far, and the only vessel is the basin. No DOM access, so the tests can load it.
- `js/renderer.js`: draws the model with WebGL 2, without a library. It touches only the canvas it is given. Without WebGL 2 the page shows the drawing.
- `js/cart.js`, `js/order.js`: cart and order-form rules. No DOM access, so the tests can load them.
- `js/app.js`: the only file that touches the page.

## Rules

- The files in `js/` are classic scripts, not modules, because browsers block modules on `file://`. They share one global scope, and their order in `index.html` matters. A new file also goes in the list at the top of `tests/shop.test.js`.
- All text on the page is in Russian. Code and comments are in English.
- Drawings use `createRandom`, never `Math.random`, so a salad looks the same on every load.
- This is a demo: prices are invented and orders are not sent. The page says so in the cart and the footer. Keep those notices until real orders work, and don't store names, phones or addresses.
