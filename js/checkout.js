import { apiRequest } from "./api.js";
import { clearCart, getCartItems, getCartTotal } from "./cart.js";
import { formatPrice } from "./menu.js";

const dialog = document.querySelector("#checkout-dialog");
const form = document.querySelector("#checkout-form");
const message = document.querySelector("#checkout-message");
const successPanel = document.querySelector("#order-success");
const orderNumber = document.querySelector("#order-number");
let submitting = false;

function renderReview() {
    const review = document.querySelector("#checkout-review");
    const total = document.querySelector("#checkout-total");
    const items = getCartItems();
    review.replaceChildren();

    items.forEach((item) => {
        const line = document.createElement("p");
        line.textContent = `${item.quantity} × ${item.name} — ${formatPrice(item.lineTotalCents)}`;
        review.append(line);
    });
    total.textContent = formatPrice(getCartTotal());
}

export function openCheckout() {
    if (!dialog || !getCartItems().length) return;
    renderReview();
    message.textContent = "";
    successPanel.hidden = true;
    form.hidden = false;
    form.reset();
    dialog.showModal();
}

form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;
    message.textContent = "";

    if (!form.reportValidity()) return;
    const items = getCartItems();
    if (!items.length) {
        message.textContent = "Your cart is empty. Add something from the menu before checking out.";
        return;
    }

    submitting = true;
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Submitting order...";

    try {
        const formData = new FormData(form);
        const result = await apiRequest("/api/orders", {
            method: "POST",
            body: JSON.stringify({
                customer: {
                    name: formData.get("name").trim(),
                    email: formData.get("email").trim()
                },
                items: items.map(({ id, quantity }) => ({ itemId: id, quantity })),
                notes: formData.get("notes").trim()
            })
        });
        const confirmedOrderNumber = result?.orderId || result?.id;
        if (!result || result.success === false || !(result.success === true || confirmedOrderNumber)) {
            throw new Error("The server did not return a confirmed order.");
        }

        orderNumber.textContent = confirmedOrderNumber || "confirmed";
        clearCart();
        form.hidden = true;
        successPanel.hidden = false;
    } catch (error) {
        message.textContent = error.message || "We couldn't place your order. Please try again.";
    } finally {
        submitting = false;
        submitButton.disabled = false;
        submitButton.textContent = "Place order";
    }
});

document.querySelectorAll("[data-close-checkout]").forEach((button) => {
    button.addEventListener("click", () => dialog?.close());
});

dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
});

window.addEventListener("checkout:start", openCheckout);
