import { apiRequest, clearConversationId, getConversationId, setConversationId } from "./api.js";
import { addItem, clearCart, getCartItems, getCartTotal, removeItem, updateQuantity } from "./cart.js";
import { formatPrice, getMenuItem } from "./menu.js";

const messagesElement = document.querySelector("#sip-messages");
const form = document.querySelector("#sip-form");
const input = document.querySelector("#sip-input");
const sendButton = form?.querySelector('[type="submit"]');
const clearButton = document.querySelector("#sip-clear");
const suggestionButtons = document.querySelectorAll("[data-prompt]");
const MAX_MESSAGE_LENGTH = 1000;
const ORDER_CONFIRMATION_CLAIM = /\b(?:order\s+(?:has\s+been|is|was)\s+(?:successfully\s+)?(?:placed|submitted|confirmed)|(?:i|we)(?:'ve| have)\s+(?:placed|submitted|confirmed)\s+your\s+order)\b/i;
const BACKEND_CONNECTION_ERROR = "I couldn't reach the Brew Haven backend. Start PostgreSQL and Ollama by running docker compose up -d postgres ollama, pull qwen2.5:7b, then start the backend with mvn spring-boot:run and try again.";
const OLLAMA_CONNECTION_ERROR = "SIP can't reach Ollama. Start it with docker compose up -d ollama, load qwen2.5:7b with docker compose exec ollama ollama pull qwen2.5:7b, and try again.";
let waiting = false;

function addMessage(role, text) {
    const bubble = document.createElement("p");
    bubble.className = `sip-message sip-message-${role}`;
    bubble.textContent = text;
    messagesElement.append(bubble);
    messagesElement.scrollTop = messagesElement.scrollHeight;
    return bubble;
}

function showWelcome() {
    messagesElement.replaceChildren();
    addMessage(
        "assistant",
        "Hi! I'm SIP, your Brew Haven Coffee Shop assistant. ☕ I can help you with our menu, coffee, prices, ingredients, recommendations, cart and orders. How can I help you today?"
    );
}

function cartSummary() {
    const items = getCartItems();
    if (!items.length) return "Your cart is currently empty.";
    const lines = items.map((item) =>
        `${item.name} × ${item.quantity} — ${formatPrice(item.lineTotalCents)}`
    );
    return `Your cart:\n${lines.join("\n")}\nSubtotal: ${formatPrice(getCartTotal())}`;
}

function navigateToHome(destination) {
    const query = destination === "checkout" ? "?checkout=1" : "?cart=1";
    window.location.href = `index.html${query}#menu`;
}

function applyCartAction(action) {
    if (!action || typeof action.action !== "string") {
        throw new TypeError("Invalid cart action.");
    }

    const item = action.productId ? getMenuItem(action.productId) : undefined;
    const quantityIsValid = Number.isInteger(action.quantity)
        && action.quantity >= 0
        && action.quantity <= 99;

    switch (action.action) {
        case "ADD":
            if (!item || !Number.isInteger(action.quantity) || action.quantity < 1 || action.quantity > 99) {
                throw new RangeError("That menu item or quantity is not available.");
            }
            addItem(item.id, action.quantity);
            return `Added ${action.quantity} × ${item.name} to your cart.`;
        case "REMOVE":
            if (!item) throw new RangeError("That menu item is not available.");
            if (!getCartItems().some((cartItem) => cartItem.id === item.id)) {
                return `${item.name} isn't in your cart.`;
            }
            removeItem(item.id);
            return `Removed ${item.name} from your cart.`;
        case "UPDATE_QUANTITY":
            if (!item || !quantityIsValid) throw new RangeError("That menu item or quantity is not available.");
            if (!getCartItems().some((cartItem) => cartItem.id === item.id)) {
                return `${item.name} isn't in your cart.`;
            }
            updateQuantity(item.id, action.quantity);
            return action.quantity === 0
                ? `Removed ${item.name} from your cart.`
                : `Updated ${item.name} to ${action.quantity}.`;
        case "CLEAR":
            clearCart();
            return "Your cart has been cleared.";
        case "VIEW":
            return cartSummary();
        case "GET_CART_TOTAL":
            return `Your cart subtotal is ${formatPrice(getCartTotal())}.`;
        case "START_CHECKOUT":
            if (!getCartItems().length) return "Add a menu item before starting checkout.";
            navigateToHome("checkout");
            return "Taking you to checkout. Your order is placed only after the shop confirms it.";
        default:
            throw new TypeError("This cart action is not supported.");
    }
}

async function sendMessage(messageText) {
    const message = messageText.trim();
    if (!message || waiting) return;

    waiting = true;
    input.value = "";
    input.disabled = true;
    sendButton.disabled = true;
    suggestionButtons.forEach((button) => {
        button.disabled = true;
    });
    if (clearButton) clearButton.disabled = true;
    addMessage("user", message);
    const typing = addMessage("typing", "SIP is thinking…");
    typing.setAttribute("aria-label", "SIP is typing");

    try {
        const result = await apiRequest("/api/sip/chat", {
            method: "POST",
            body: JSON.stringify({
                message,
                sessionId: getConversationId()
            })
        }, 320000);
        typing.remove();

        if (typeof result?.sessionId === "string") {
            setConversationId(result.sessionId);
        }
        if (result?.success !== true || typeof result?.message !== "string" || !result.message.trim()) {
            throw new Error("Invalid SIP response.");
        }
        const reply = ORDER_CONFIRMATION_CLAIM.test(result.message)
            ? "I can't confirm an order through chat. Please complete checkout; the website will confirm it only after the backend accepts it."
            : result.message.trim();

        if (result.cartAction) {
            try {
                const actionResult = applyCartAction(result.cartAction);
                addMessage("assistant", result.cartAction.action === "VIEW" ? actionResult : reply);
            } catch {
                addMessage("assistant", "I couldn't apply that cart change. Please check your cart and try again.");
            }
        } else {
            addMessage("assistant", reply);
        }
    } catch (error) {
        typing.remove();
        const errorMessage = error.status === 0
            ? BACKEND_CONNECTION_ERROR
            : error.status === 503 && /AI service/i.test(error.message)
                ? OLLAMA_CONNECTION_ERROR
                : error.status === 503
                    ? "Brew Haven couldn't reach its database. Check that PostgreSQL is running, then try again."
                    : "SIP couldn't complete that request. Please try again.";
        addMessage("assistant", errorMessage);
    } finally {
        waiting = false;
        input.disabled = false;
        sendButton.disabled = false;
        suggestionButtons.forEach((button) => {
            button.disabled = false;
        });
        if (clearButton) clearButton.disabled = false;
        input.focus();
    }
}

form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (input.value.length > MAX_MESSAGE_LENGTH) {
        input.setCustomValidity(`Please keep your message under ${MAX_MESSAGE_LENGTH} characters.`);
        input.reportValidity();
        input.setCustomValidity("");
        return;
    }
    void sendMessage(input.value);
});

suggestionButtons.forEach((button) => {
    button.addEventListener("click", () => {
        void sendMessage(button.dataset.prompt || "");
    });
});

input?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        form.requestSubmit();
    }
});

clearButton?.addEventListener("click", async () => {
    const oldSessionId = getConversationId();
    clearButton.disabled = true;
    input.disabled = true;
    clearConversationId();
    showWelcome();
    input.value = "";
    try {
        await apiRequest(`/api/sip/chat/${encodeURIComponent(oldSessionId)}`, { method: "DELETE" });
    } catch (error) {
        console.warn("The prior SIP conversation could not be removed from the backend.", error);
    } finally {
        clearButton.disabled = false;
        input.disabled = false;
        input.focus();
    }
});

showWelcome();
getConversationId();
