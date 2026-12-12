const DEFAULT_API_BASE_URL = "http://localhost:8080";
const configuredApiBaseUrl = window.BREW_HAVEN_CONFIG?.apiBaseUrl
    || document.querySelector('meta[name="api-base-url"]')?.content
    || DEFAULT_API_BASE_URL;
const API_BASE_URL = configuredApiBaseUrl.replace(/\/+$/, "");
let inMemoryConversationId = "";

export class ApiError extends Error {
    constructor(message, status = 0) {
        super(message);
        this.name = "ApiError";
        this.status = status;
    }
}

export async function apiRequest(path, options = {}, timeoutMs = 30000) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(`${API_BASE_URL}${path}`, {
            ...options,
            headers: {
                Accept: "application/json",
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...options.headers
            },
            signal: controller.signal
        });
        const contentType = response.headers.get("content-type") || "";
        const result = contentType.includes("application/json")
            ? await response.json()
            : await response.text();

        if (!response.ok) {
            const message = typeof result === "object" && result
                ? result.message || result.error
                : result;
            throw new ApiError(message || `The server returned ${response.status}.`, response.status);
        }

        return result;
    } catch (error) {
        if (error.name === "AbortError") {
            throw new ApiError("The request timed out. Please try again.");
        }
        if (error instanceof ApiError) {
            throw error;
        }
        throw new ApiError("Unable to reach Brew Haven. Check that the backend is running and try again.");
    } finally {
        window.clearTimeout(timeoutId);
    }
}

export function getConversationId() {
    const storageKey = "brew-haven-sip-conversation";
    try {
        let conversationId = sessionStorage.getItem(storageKey);
        if (!conversationId) {
            conversationId = globalThis.crypto?.randomUUID?.()
                || `sip-${Date.now()}-${Math.random().toString(36).slice(2)}`;
            sessionStorage.setItem(storageKey, conversationId);
        }
        return conversationId;
    } catch (error) {
        console.warn("Session storage is unavailable; SIP will use an in-memory conversation ID.", error);
        inMemoryConversationId ||= `sip-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        return inMemoryConversationId;
    }
}

export function clearConversationId() {
    inMemoryConversationId = "";
    try {
        sessionStorage.removeItem("brew-haven-sip-conversation");
    } catch (error) {
        console.warn("The SIP conversation ID could not be removed from session storage.", error);
    }
}

export function setConversationId(conversationId) {
    if (typeof conversationId !== "string" || !conversationId.trim()) return;
    try {
        sessionStorage.setItem("brew-haven-sip-conversation", conversationId);
    } catch (error) {
        console.warn("The new SIP conversation ID could not be persisted for this tab.", error);
        inMemoryConversationId = conversationId;
    }
}
