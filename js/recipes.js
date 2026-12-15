// What the shop sells. Prices are placeholders for the demo.

const SIZES = [
    { id: 'portion', name: 'Порция', weight: '300 г' },
    { id: 'bowl', name: 'Салатник', weight: '1 кг' },
    { id: 'basin', name: 'Тазик', weight: '3 кг' }
];

// The number next to each ingredient is its share of the salad. The drawing uses the same shares.
const RECIPES = [
    {
        id: 'classic',
        name: 'Классический',
        description: 'Тот самый, с «Докторской» и солёным огурцом.',
        ingredients: { potato: 5, carrot: 3, sausage: 5, egg: 4, pickle: 3, pea: 5, mayonnaise: 2 },
        prices: { portion: 320, bowl: 890, basin: 2490 }
    },
    {
        id: 'chicken',
        name: 'С курицей',
        description: 'Полегче: грудка вместо колбасы, огурец свежий.',
        ingredients: { potato: 4, carrot: 3, chicken: 6, egg: 4, cucumber: 4, pea: 4, mayonnaise: 2 },
        prices: { portion: 340, bowl: 950, basin: 2650 }
    },
    {
        id: 'crab',
        name: 'С крабом',
        description: 'Камчатский краб и хрустящий огурец.',
        ingredients: { potato: 4, crab: 7, egg: 4, cucumber: 4, pea: 4, mayonnaise: 2 },
        prices: { portion: 690, bowl: 1990, basin: 5690 }
    },
    {
        id: 'salmon',
        name: 'С лососем',
        description: 'Слабосолёный лосось и каперсы.',
        ingredients: { potato: 5, salmon: 6, egg: 4, cucumber: 3, pea: 4, caper: 2, mayonnaise: 2 },
        prices: { portion: 590, bowl: 1690, basin: 4890 }
    },
    {
        id: 'oldMoscow',
        name: 'Старомосковский',
        description: 'С языком и раковыми шейками, ближе к рецепту Люсьена Оливье.',
        ingredients: { potato: 4, tongue: 5, crayfish: 3, egg: 4, pickle: 3, caper: 2, mayonnaise: 2 },
        prices: { portion: 790, bowl: 2290, basin: 6490 }
    },
    {
        id: 'lean',
        name: 'Постный',
        description: 'Без мяса и яиц, с грибами.',
        ingredients: { potato: 6, carrot: 4, mushroom: 5, pickle: 4, pea: 6, leanMayonnaise: 2 },
        prices: { portion: 290, bowl: 820, basin: 2290 }
    }
];

function findRecipe(recipeId) {
    return RECIPES.find(recipe => recipe.id === recipeId);
}

function findSize(sizeId) {
    return SIZES.find(size => size.id === sizeId);
}
