// Checks the order form. Dates are 'YYYY-MM-DD' strings in local time, as <input type="date"> gives them.

const MIN_PHONE_DIGITS = 10;

function toDateInputValue(date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

function getEarliestDeliveryDate(today) {
    return toDateInputValue(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
}

// In December almost everyone orders for the New Year's table.
function getDefaultDeliveryDate(today) {
    const isBeforeNewYearsEve = today.getMonth() === 11 && today.getDate() < 31;
    return isBeforeNewYearsEve ? `${today.getFullYear()}-12-31` : '';
}

function findOrderErrors(order, earliestDate) {
    const errors = {};
    if (!order.name.trim())
        errors.name = 'Напишите, как к вам обращаться.';
    if (order.phone.replace(/\D/g, '').length < MIN_PHONE_DIGITS)
        errors.phone = 'Введите номер целиком, например +7 900 000-00-00.';
    if (!order.address.trim())
        errors.address = 'Укажите улицу, дом и квартиру.';
    if (!order.date)
        errors.date = 'Выберите день доставки.';
    else if (order.date < earliestDate)
        errors.date = 'Самая ранняя доставка завтра. Выберите другой день.';
    return errors;
}
