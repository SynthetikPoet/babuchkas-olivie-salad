// Connects the page to the recipes, the drawings, the cart and the order form.

const DEFAULT_SIZE_ID = 'bowl';
const CART_STORAGE_KEY = 'olivie-cart';

const getElement = id => document.getElementById(id);
const priceFormat = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });

const cartDialog = getElement('cart');
const orderForm = getElement('order-form');
let cart = loadCart();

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

getElement('hero-salad').innerHTML = drawSalad(findRecipe('classic'), 'basin');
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
