const BUILT_IN_MENU_ITEMS = [
    {
        id: "classic-espresso",
        name: "Classic Espresso",
        description: "Rich and bold espresso prepared from premium roasted beans.",
        priceCents: 499,
        category: "Hot Coffee",
        image: "images/coffee1.jpg",
        imageAlt: "A freshly pulled espresso"
    },
    {
        id: "cappuccino",
        name: "Cappuccino",
        description: "Smooth espresso topped with creamy steamed milk and foam.",
        priceCents: 549,
        category: "Hot Coffee",
        image: "images/coffee2.jpg",
        imageAlt: "A creamy cappuccino"
    },
    {
        id: "vanilla-latte",
        name: "Vanilla Latte",
        description: "Delicious latte blended with fresh milk and vanilla syrup.",
        priceCents: 599,
        category: "Hot Coffee",
        image: "images/coffee3.jpg",
        imageAlt: "A vanilla latte"
    },
    {
        id: "chocolate-mocha",
        name: "Chocolate Mocha",
        description: "Espresso mixed with chocolate and topped with whipped cream.",
        priceCents: 649,
        category: "Hot Coffee",
        image: "images/coffee4.jpg",
        imageAlt: "A chocolate mocha"
    },
    {
        id: "iced-coffee",
        name: "Iced Coffee",
        description: "Refreshing cold brew served over ice with a smooth finish.",
        priceCents: 479,
        category: "Cold Coffee",
        image: "images/coffee5.jpg",
        imageAlt: "Iced coffee served over ice"
    },
    {
        id: "black-coffee",
        name: "Black Coffee",
        description: "Strong, aromatic, and freshly brewed for coffee lovers.",
        priceCents: 399,
        category: "Hot Coffee",
        image: "images/coffee6.jpg",
        imageAlt: "A cup of black coffee"
    }
];

export let MENU_ITEMS = Object.freeze(BUILT_IN_MENU_ITEMS);

export function getMenuItem(itemId) {
    return MENU_ITEMS.find((item) => item.id === itemId);
}

export function formatPrice(priceCents) {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD"
    }).format(priceCents / 100);
}

export function setMenuItems(items) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new TypeError("The backend menu response must be a non-empty array.");
    }

    const fallbackById = new Map(BUILT_IN_MENU_ITEMS.map((item) => [item.id, item]));
    const normalizedItems = items.map((item) => {
        if (typeof item.id !== "string" || typeof item.name !== "string"
                || typeof item.description !== "string" || !Number.isSafeInteger(item.priceCents)
                || item.priceCents < 0) {
            throw new TypeError("The backend returned an invalid menu item.");
        }

        const fallback = fallbackById.get(item.id);
        return Object.freeze({
            ...item,
            category: item.category || "Menu",
            image: item.image || fallback?.image || "",
            imageAlt: fallback?.imageAlt || item.name
        });
    });

    MENU_ITEMS = Object.freeze(normalizedItems);
    window.dispatchEvent(new CustomEvent("menu:updated"));
}

function makeElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

export function initializeMenu(onAddToCart) {
    const menuContainer = document.querySelector("#menu-items");
    const searchInput = document.querySelector("#menu-search");
    const categorySelect = document.querySelector("#menu-category");
    if (!menuContainer || !searchInput || !categorySelect) return;

    [...new Set(MENU_ITEMS.map((item) => item.category))].forEach((category) => {
        const option = document.createElement("option");
        option.value = category;
        option.textContent = category;
        categorySelect.append(option);
    });

    const render = () => {
        const query = searchInput.value.trim().toLocaleLowerCase();
        const category = categorySelect.value;
        const visibleItems = MENU_ITEMS.filter((item) => {
            const matchesSearch = `${item.name} ${item.description} ${item.category}`
                .toLocaleLowerCase().includes(query);
            return matchesSearch && (category === "all" || item.category === category);
        });
        menuContainer.replaceChildren();

        if (!visibleItems.length) {
            menuContainer.append(makeElement("p", "menu-empty", "No drinks match your search."));
            return;
        }

        visibleItems.forEach((item) => {
            const card = makeElement("article", "menu-card");
            const image = document.createElement("img");
            image.src = item.image;
            image.alt = item.imageAlt;
            image.loading = "lazy";

            const content = makeElement("div", "menu-content");
            content.append(makeElement("span", "menu-category", item.category));
            content.append(makeElement("h3", "", item.name));
            content.append(makeElement("p", "", item.description));

            const priceRow = makeElement("div", "price-row");
            priceRow.append(makeElement("span", "menu-price", formatPrice(item.priceCents)));
            const addButton = makeElement("button", "menu-add", "Add to cart");
            addButton.type = "button";
            addButton.dataset.addItem = item.id;
            addButton.addEventListener("click", () => onAddToCart(item.id, 1));
            priceRow.append(addButton);
            content.append(priceRow);

            card.append(image, content);
            menuContainer.append(card);
        });
    };

    searchInput.addEventListener("input", render);
    categorySelect.addEventListener("change", render);
    window.addEventListener("menu:updated", () => {
        const selectedCategory = categorySelect.value;
        const categories = [...new Set(MENU_ITEMS.map((item) => item.category))];
        categorySelect.replaceChildren(new Option("All drinks", "all"));
        categories.forEach((category) => categorySelect.add(new Option(category, category)));
        categorySelect.value = categories.includes(selectedCategory) ? selectedCategory : "all";
        render();
    });
    render();
}
