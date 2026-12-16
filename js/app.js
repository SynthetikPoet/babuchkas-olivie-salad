// Connects the page to the recipes, the drawings, the cart and the order form.

const DEFAULT_SIZE_ID = 'bowl';
const CART_STORAGE_KEY = 'olivie-cart';

// How far an arrow key moves the big salad, in the units of the drawings: to the right and down.
const KEY_MOVES = { ArrowLeft: [-34, 0], ArrowRight: [34, 0], ArrowUp: [0, -17], ArrowDown: [0, 17] };
// A hand that rests this long before letting go wants the salad to stay where it is.
const REST_MILLISECONDS = 80;

const getElement = id => document.getElementById(id);
const priceFormat = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });

const cartDialog = getElement('cart');
const orderForm = getElement('order-form');
let cart = loadCart();

/* ---------- the big salad ---------- */

// A 3D model that the visitor can turn. Where the browser can't show it, the drawing takes its place.
function showBigSalad() {
    const heroSalad = getElement('hero-salad');
    const canvas = getElement('hero-canvas');
    const classic = findRecipe('classic');
    const showDrawing = () => {
        heroSalad.innerHTML = drawSalad(classic, 'basin');
        heroSalad.removeAttribute('tabindex');
    };

    try {
        const model = buildSaladModel(classic);
        letSaladTurn(heroSalad, createRenderer(canvas, model), model.duration);
        canvas.addEventListener('webglcontextlost', showDrawing);
    } catch (error) {
        console.warn(error);
        showDrawing();
    }
}

function letSaladTurn(heroSalad, renderer, duration) {
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hint = getElement('hero-hint');
    let view = isCalm ? getStartView() : getOpeningView();
    let time = isCalm ? duration : 0;
    let drag = null;
    let frame = 0;
    let lastFrameTime = null;

    // draws only while something moves.
    const requestFrame = () => { frame ||= requestAnimationFrame(drawFrame); };
    const drawFrame = now => {
        const seconds = lastFrameTime === null ? 0 : (now - lastFrameTime) / 1000;
        time += seconds;
        if (!drag)
            view = spinView(view, seconds);
        renderer.draw(view, time);

        const isMoving = time < duration || (!drag && view.spin !== 0);
        frame = 0;
        lastFrameTime = isMoving ? now : null;
        if (isMoving)
            requestFrame();
    };
    const turn = (distanceX, distanceY) => {
        view = turnView(view, distanceX, distanceY);
        hint.hidden = true;
        requestFrame();
    };

    heroSalad.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0)
            return;
        heroSalad.setPointerCapture(event.pointerId);
        view = { ...view, spin: 0 };
        drag = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    });
    heroSalad.addEventListener('pointermove', event => {
        if (!drag || !event.isPrimary)
            return;
        const distanceX = event.clientX - drag.x;
        const distanceY = event.clientY - drag.y;
        // a finger that starts up or down scrolls the page.
        if (event.pointerType === 'touch' && !drag.isTurning && Math.abs(distanceX) <= Math.abs(distanceY))
            return;

        const unitsPerPixel = VIEW_WIDTH / heroSalad.clientWidth;
        const oldYaw = view.yaw;
        turn(distanceX * unitsPerPixel, distanceY * unitsPerPixel);

        // the spin that goes on after the hand lets go.
        const seconds = Math.max(event.timeStamp - drag.time, 8) / 1000;
        view.spin = (view.yaw - oldYaw) / seconds;
        drag = { x: event.clientX, y: event.clientY, time: event.timeStamp, isTurning: true };
    });
    const letGo = event => {
        if (!drag || !event.isPrimary)
            return;
        if (isCalm || event.timeStamp - drag.time > REST_MILLISECONDS)
            view = { ...view, spin: 0 };
        drag = null;
        requestFrame();
    };
    heroSalad.addEventListener('pointerup', letGo);
    heroSalad.addEventListener('pointercancel', letGo);

    heroSalad.tabIndex = 0;
    heroSalad.addEventListener('keydown', event => {
        const move = KEY_MOVES[event.key];
        if (!move || event.altKey || event.ctrlKey || event.metaKey)
            return;
        event.preventDefault();
        turn(...move);
    });

    // it also calls back once at the start, and that draws the first frame.
    new ResizeObserver(requestFrame).observe(heroSalad);
}

/* ---------- menu ---------- */

function renderRecipe(recipe) {
    const ingredients = Object.keys(recipe.ingredients)
        .map(id => `<li>${drawIngredient(id)}${INGREDIENTS[id].name}</li>`).join('');
    const sizes = SIZES.map(size => `
        <label class="size">
            <input type="radio" name="size-${recipe.id}" value="${size.id}" ${size.id === DEFAULT_SIZE_ID ? 'checked' : ''}>
            <span>${size.name}<small>${size.weight}</small></span>
        </label>`).join('');

    return `
        <article class="recipe" data-recipe="${recipe.id}" aria-labelledby="recipe-${recipe.id}">
            <div class="recipe-picture">${drawSalad(recipe, DEFAULT_SIZE_ID)}</div>
            <div class="recipe-text">
                <h3 id="recipe-${recipe.id}">${recipe.name}</h3>
                <p>${recipe.description}</p>
                <ul class="ingredients" aria-label="Состав">${ingredients}</ul>
                <fieldset class="sizes">
                    <legend class="visually-hidden">Размер</legend>${sizes}
                </fieldset>
                <div class="recipe-buy">
                    <output class="price">${priceFormat.format(recipe.prices[DEFAULT_SIZE_ID])}</output>
                    <button class="button" type="button" data-add aria-label="В корзину: ${recipe.name}">В корзину</button>
                </div>
            </div>
        </article>`;
}

function showSize(recipeElement, sizeId) {
    const recipe = findRecipe(recipeElement.dataset.recipe);
    recipeElement.querySelector('.recipe-picture').innerHTML = drawSalad(recipe, sizeId);
    recipeElement.querySelector('.price').textContent = priceFormat.format(recipe.prices[sizeId]);
}

function addToCart(recipeElement) {
    const recipe = findRecipe(recipeElement.dataset.recipe);
    const size = findSize(recipeElement.querySelector('input:checked').value);
    updateCart(`${recipe.id}:${size.id}`, 1);
    getElement('announcement').textContent = `${recipe.name}, ${size.weight}: в корзине. Всего ${countItems(cart)}.`;
}

/* ---------- cart ---------- */

// Browsers can block storage, for example in a private window. The cart then lasts until the page is closed.
function loadCart() {
    try {
        return parseCart(localStorage.getItem(CART_STORAGE_KEY));
    } catch {
        return {};
    }
}

function saveCart() {
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
        // nothing to do: the cart in memory still works.
    }
}

function updateCart(key, delta) {
    cart = changeQuantity(cart, key, delta);
    saveCart();
    renderCart();
}

function renderCart() {
    const count = countItems(cart);
    getElement('cart-count').textContent = count || '';
    getElement('cart-empty').hidden = count > 0;
    getElement('cart-full').hidden = count === 0;
    getElement('cart-total').textContent = priceFormat.format(getCartTotal(cart));
    getElement('cart-lines').innerHTML = getCartLines(cart).map(line => `
        <li class="cart-line">
            <span class="cart-line-name">${line.recipe.name}<small>${line.size.name}, ${line.size.weight}</small></span>
            <span class="quantity">
                <button type="button" data-key="${line.key}" data-delta="-1" aria-label="Убрать: ${line.recipe.name}, ${line.size.weight}">−</button>
                <span>${line.quantity}</span>
                <button type="button" data-key="${line.key}" data-delta="1" aria-label="Добавить: ${line.recipe.name}, ${line.size.weight}">+</button>
            </span>
            <span class="cart-line-price">${priceFormat.format(line.price)}</span>
        </li>`).join('');
}

function openCart() {
    getElement('cart-done').hidden = true;
    renderCart();
    cartDialog.showModal();
}

function changeCartLine(button) {
    const { key, delta } = button.dataset;
    updateCart(key, Number(delta));

    // the list was redrawn, so put the keyboard focus back where it was.
    const sameButton = cartDialog.querySelector(`[data-key="${key}"][data-delta="${delta}"]`);
    (sameButton || getElement('cart-title')).focus();
}

/* ---------- order ---------- */

function showOrderErrors(errors) {
    for (const field of ['name', 'phone', 'address', 'date']) {
        orderForm.elements[field].setAttribute('aria-invalid', String(field in errors));
        getElement(`order-${field}-error`).textContent = errors[field] || '';
    }
}

function submitOrder(event) {
    event.preventDefault();
    const order = Object.fromEntries(new FormData(orderForm));
    const errors = findOrderErrors(order, getEarliestDeliveryDate(new Date()));
    showOrderErrors(errors);

    const [firstWrongField] = Object.keys(errors);
    if (firstWrongField) {
        orderForm.elements[firstWrongField].focus();
        return;
    }

    const deliveryDay = dateFormat.format(new Date(`${order.date}T00:00`));
    getElement('done-text').textContent = `Доставка ${deliveryDay}, сумма ${priceFormat.format(getCartTotal(cart))}.`;

    cart = {};
    saveCart();
    renderCart();
    resetOrderForm();
    getElement('cart-empty').hidden = true;
    getElement('cart-done').hidden = false;
    getElement('cart-title').focus();
}

function resetOrderForm() {
    const today = new Date();
    orderForm.reset();
    orderForm.elements.date.min = getEarliestDeliveryDate(today);
    orderForm.elements.date.value = getDefaultDeliveryDate(today);
}

/* ---------- start ---------- */

showBigSalad();
getElement('menu-grid').innerHTML = RECIPES.map(renderRecipe).join('');
resetOrderForm();
renderCart();

getElement('menu-grid').addEventListener('change', event =>
    showSize(event.target.closest('.recipe'), event.target.value));
getElement('menu-grid').addEventListener('click', event => {
    if (event.target.closest('[data-add]'))
        addToCart(event.target.closest('.recipe'));
});

getElement('cart-button').addEventListener('click', openCart);
getElement('cart-close').addEventListener('click', () => cartDialog.close());
getElement('cart-lines').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button)
        changeCartLine(button);
});
cartDialog.addEventListener('click', event => {
    // a click on the dialog itself, not on its content, is a click on the backdrop.
    if (event.target === cartDialog || event.target.closest('[data-close-cart]'))
        cartDialog.close();
});
orderForm.addEventListener('submit', submitOrder);
