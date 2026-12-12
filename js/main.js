import { apiRequest } from "./api.js";
import { addItem } from "./cart.js";
import { initializeMenu, setMenuItems } from "./menu.js";
import { openCheckout } from "./checkout.js";

initializeMenu((itemId, quantity) => addItem(itemId, quantity));
void apiRequest("/api/menu")
    .then(setMenuItems)
    .catch((error) => console.warn("Using the bundled Brew Haven menu because the API is unavailable.", error));

function closeCart() {
    document.querySelector("#cart-panel").classList.remove("is-open");
    document.querySelector("#cart-panel").setAttribute("aria-hidden", "true");
    document.body.classList.remove("cart-open");
}

function openCart() {
    document.querySelector("#cart-panel").classList.add("is-open");
    document.querySelector("#cart-panel").setAttribute("aria-hidden", "false");
    document.body.classList.add("cart-open");
    document.querySelector("[data-close-cart]").focus();
}

document.querySelectorAll("[data-open-cart]").forEach((button) => {
    button.addEventListener("click", openCart);
});

document.querySelectorAll("[data-close-cart]").forEach((button) => {
    button.addEventListener("click", closeCart);
});

document.querySelector("[data-start-checkout]")?.addEventListener("click", () => {
    closeCart();
    openCheckout();
});

const query = new URLSearchParams(window.location.search);
if (query.has("cart") || query.has("checkout")) {
    history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    if (query.has("checkout")) {
        openCheckout();
    } else {
        openCart();
    }
}

window.addEventListener("cart:open", openCart);

const contactForm = document.querySelector("#contact-form");
contactForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const feedback = document.querySelector("#contact-feedback");
    feedback.textContent = "";
    if (!contactForm.reportValidity()) return;

    const submitButton = contactForm.querySelector('[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Sending...";
    try {
        const values = Object.fromEntries(new FormData(contactForm));
        await apiRequest("/api/contact", {
            method: "POST",
            body: JSON.stringify(values)
        });
        feedback.textContent = "Thanks for reaching out. Your message was sent.";
        contactForm.reset();
    } catch (error) {
        feedback.textContent = `We couldn't send your message. ${error.message}`;
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Send Message";
    }
});
