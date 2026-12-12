import { getMenuItem } from "./menu.js";

const CART_STORAGE_KEY = "brew-haven-cart-v1";
const cart = new Map();

function persistCart() {
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([...cart.entries()]));
    } catch (error) {
        console.warn("Cart changes will not persist in this browser.", error);
    }
}

function notifyCartChanged() {
    persistCart();
    window.dispatchEvent(new CustomEvent("cart:change", { detail: { items: getCartItems() } }));
}

function restoreCart() {
    try {
        const savedCart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
        if (!Array.isArray(savedCart)) throw new TypeError("Saved cart must be an array.");

        savedCart.forEach(([itemId, quantity]) => {
            if (getMenuItem(itemId) && Number.isInteger(quantity) && quantity > 0 && quantity <= 99) {
                cart.set(itemId, quantity);
            }
        });
    } catch (error) {
        console.warn("Saved cart could not be restored; starting with an empty cart.", error);
        try {
            localStorage.removeItem(CART_STORAGE_KEY);
        } catch (storageError) {
            console.warn("The invalid saved cart could not be cleared.", storageError);
        }
    }
}

export function getCartItems() {
    return [...cart.entries()].map(([itemId, quantity]) => ({
        ...getMenuItem(itemId),
        quantity,
        lineTotalCents: getMenuItem(itemId).priceCents * quantity
    }));
}

export function getCartTotal() {
    return getCartItems().reduce((total, item) => total + item.lineTotalCents, 0);
}

export function addItem(itemId, quantity = 1) {
    if (!getMenuItem(itemId)) throw new RangeError("That menu item is not available.");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        throw new RangeError("Quantity must be a whole number between 1 and 99.");
    }
    const nextQuantity = (cart.get(itemId) || 0) + quantity;
    if (nextQuantity > 99) throw new RangeError("A maximum of 99 of each item can be ordered.");
    cart.set(itemId, nextQuantity);
    notifyCartChanged();
}

export function removeItem(itemId) {
    if (cart.delete(itemId)) notifyCartChanged();
}

export function updateQuantity(itemId, quantity) {
    if (!getMenuItem(itemId)) throw new RangeError("That menu item is not available.");
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
        throw new RangeError("Quantity must be a whole number between 0 and 99.");
    }
    if (quantity === 0) {
        removeItem(itemId);
        return;
    }
    cart.set(itemId, quantity);
    notifyCartChanged();
}

export function clearCart() {
    if (cart.size) {
        cart.clear();
        notifyCartChanged();
    }
}

function button(label, action, itemId, className) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = className;
    control.textContent = label;
    control.setAttribute("aria-label", `${action} ${itemId}`);
    control.dataset.cartAction = action;
    control.dataset.itemId = itemId;
    return control;
}

function renderCart() {
    const itemsContainer = document.querySelector("#cart-items");
    const emptyMessage = document.querySelector("#cart-empty");
    const total = document.querySelector("#cart-total");
    const countElement = document.querySelector("[data-cart-count]");
    const checkoutButton = document.querySelector("[data-start-checkout]");
    if (!itemsContainer || !emptyMessage || !total || !countElement || !checkoutButton) return;

    const items = getCartItems();
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    countElement.textContent = String(count);
    countElement.setAttribute("aria-label", `${count} items in cart`);
    total.textContent = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD"
    }).format(getCartTotal() / 100);
    emptyMessage.hidden = items.length > 0;
    checkoutButton.disabled = items.length === 0;
    itemsContainer.replaceChildren();

    items.forEach((item) => {
        const row = document.createElement("article");
        row.className = "cart-item";
        const details = document.createElement("div");
        details.className = "cart-item-details";
        const name = document.createElement("h3");
        name.textContent = item.name;
        const lineTotal = document.createElement("p");
        lineTotal.textContent = new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD"
        }).format(item.lineTotalCents / 100);
        details.append(name, lineTotal);

        const controls = document.createElement("div");
        controls.className = "quantity-controls";
        const decreaseButton = button("−", "decrease", item.name, "quantity-button");
        const quantityLabel = document.createElement("span");
        quantityLabel.textContent = String(item.quantity);
        const increaseButton = button("+", "increase", item.name, "quantity-button");
        increaseButton.disabled = item.quantity >= 99;
        controls.append(
            decreaseButton,
            quantityLabel,
            increaseButton,
            button("Remove", "remove", item.name, "cart-remove")
        );
        controls.children[0].dataset.itemId = item.id;
        controls.children[2].dataset.itemId = item.id;
        controls.children[3].dataset.itemId = item.id;
        row.append(details, controls);
        itemsContainer.append(row);
    });
}

document.addEventListener("click", (event) => {
    const control = event.target.closest("[data-cart-action]");
    if (!control) return;
    const { itemId, cartAction } = control.dataset;
    const quantity = cart.get(itemId) || 0;

    if (cartAction === "increase") addItem(itemId);
    if (cartAction === "decrease") updateQuantity(itemId, quantity - 1);
    if (cartAction === "remove") removeItem(itemId);
});

restoreCart();
window.addEventListener("cart:change", renderCart);
renderCart();
