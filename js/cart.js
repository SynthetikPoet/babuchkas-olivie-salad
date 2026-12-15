// The cart is a plain object: { 'recipeId:sizeId': quantity }. These functions never change it in place.

function changeQuantity(cart, key, delta) {
    const quantity = (cart[key] || 0) + delta;
    const nextCart = { ...cart, [key]: quantity };
    if (quantity <= 0)
        delete nextCart[key];
    return nextCart;
}

function getCartLines(cart) {
    return Object.entries(cart).map(([key, quantity]) => {
        const [recipeId, sizeId] = key.split(':');
        const recipe = findRecipe(recipeId);
        return { key, quantity, recipe, size: findSize(sizeId), price: recipe.prices[sizeId] * quantity };
    });
}

function getCartTotal(cart) {
    return getCartLines(cart).reduce((total, line) => total + line.price, 0);
}

function countItems(cart) {
    return Object.values(cart).reduce((count, quantity) => count + quantity, 0);
}

// A saved cart can be older than the menu, so keep only what is still sold.
function parseCart(text) {
    let saved;
    try {
        saved = JSON.parse(text);
    } catch {
        return {};
    }

    const cart = {};
    for (const [key, quantity] of Object.entries(saved || {})) {
        const [recipeId, sizeId] = key.split(':');
        if (findRecipe(recipeId) && findSize(sizeId) && Number.isInteger(quantity) && quantity > 0)
            cart[key] = quantity;
    }
    return cart;
}
