import type {
    MyContextMenuItem,
    MyContextMenuLike,
    MyContextMenuOptions,
    MyMenuEvent,
} from "./types";

export type {
    MyContextMenuItem,
    MyContextMenuLike,
    MyContextMenuOptions,
    MyMenuEvent,
} from "./types";

function toPlainText(htmlOrText: string = ""): string {
    if (!htmlOrText) return "";
    if (!htmlOrText.includes("<") && !htmlOrText.includes("&")) {
        return htmlOrText;
    }
    if (typeof document === "undefined") return htmlOrText;
    const tmp = document.createElement("div");
    tmp.innerHTML = htmlOrText;
    return (tmp.textContent || tmp.innerText || "").trim();
}

export class MyContextMenu implements MyContextMenuLike {
    public target: HTMLElement | null = null;
    public title: string = "";
    public items: MyContextMenuItem[] = [];
    public on_context_menu: ((event: any) => void) | null = null;
    public menu: HTMLElement | null = null;

    private _activeSubmenus: { el: HTMLElement; level: number; parentEl: HTMLElement }[] = [];
    private _subOpenTimer: any = null;
    private _subCloseTimer: any = null;

    private _docPointerDownHandler: ((e: Event) => void) | null = null;
    private _docKeyDownHandler: ((e: KeyboardEvent) => void) | null = null;
    private _winScrollResizeHandler: (() => void) | null = null;

    constructor(options: MyContextMenuOptions = {}) {
        if (options.title !== undefined) {
            this.title = options.title;
        }
        if (Array.isArray(options.items)) {
            this.items = options.items;
        }
        this.init();
    }

    public init(): void {
        this.create_menu();
        this.bind_events();
    }

    public create_menu(): void {
        if (typeof document === "undefined") return;
        this.menu = document.createElement("div");
        this.menu.className = "my-context-menu";
        this.menu.setAttribute("role", "menu");
        this.menu.tabIndex = -1;

        this.menu.addEventListener("click", (e) => this.handle_menu_click(e));
        this.menu.addEventListener("contextmenu", (e) => e.preventDefault());

        if (this.title) {
            this.create_title();
        }
        this.create_menu_items();
        document.body.appendChild(this.menu);
    }

    public create_title(): void {
        if (!this.menu || !this.title) return;

        const titleEl = document.createElement("div");
        titleEl.className = "my-context-menu__title";
        titleEl.textContent = this.title;
        this.menu.appendChild(titleEl);
    }

    private _buildItemElement(item: MyContextMenuItem, index: number, level: number = 0): HTMLElement | null {
        if (!item || item.hidden) return null;

        if (item.divider || item.separator) {
            const sep = document.createElement("div");
            sep.className = "my-context-menu__separator";
            sep.setAttribute("role", "separator");
            return sep;
        }

        const subItems = item.submenu || item.items;
        const hasSubmenu = Array.isArray(subItems) && subItems.length > 0;

        const menuItem = document.createElement("div");
        const extraClass = item.class ? ` ${item.class}` : "";
        const disabledClass = item.disabled ? " is-disabled" : "";
        const subClass = hasSubmenu ? " has-submenu" : "";
        menuItem.className = `my-context-menu__item${extraClass}${disabledClass}${subClass}`;
        menuItem.setAttribute("role", "menuitem");
        if (item.disabled) {
            menuItem.setAttribute("aria-disabled", "true");
        }

        (menuItem as any).__menuItem = item;

        const actionKey = item.action !== undefined ? String(item.action) : `__idx_${index}`;
        menuItem.dataset.action = actionKey;
        menuItem.dataset.itemIndex = String(index);

        const content = document.createElement("span");
        content.className = "my-context-menu__item-content";

        if (item.icon) {
            const iconEl = document.createElement("i");
            iconEl.className = `my-context-menu__icon ${item.icon}`;
            iconEl.setAttribute("aria-hidden", "true");
            content.appendChild(iconEl);
        }

        const labelEl = document.createElement("span");
        labelEl.className = "my-context-menu__label";
        labelEl.innerHTML = item.label || "";
        content.appendChild(labelEl);

        menuItem.appendChild(content);

        if (item.shortcut) {
            const shortcutEl = document.createElement("span");
            shortcutEl.className = "my-context-menu__shortcut";
            shortcutEl.textContent = item.shortcut;
            menuItem.appendChild(shortcutEl);
        } else if (hasSubmenu) {
            const arrowEl = document.createElement("i");
            arrowEl.className = "my-context-menu__arrow fa fa-chevron-right";
            arrowEl.setAttribute("aria-hidden", "true");
            menuItem.appendChild(arrowEl);
        }

        menuItem.title = item.title || toPlainText(item.label || "");

        if (hasSubmenu) {
            menuItem.addEventListener("mouseenter", () => {
                this._onSubmenuItemEnter(menuItem, subItems!, level + 1);
            });
            menuItem.addEventListener("mouseleave", () => {
                this._onSubmenuItemLeave();
            });
        } else {
            menuItem.addEventListener("mouseenter", () => {
                this._onRegularItemEnter(level);
            });
        }

        return menuItem;
    }

    private _onSubmenuItemEnter(parentEl: HTMLElement, subItems: MyContextMenuItem[], level: number): void {
        clearTimeout(this._subCloseTimer);
        clearTimeout(this._subOpenTimer);

        this._subOpenTimer = setTimeout(() => {
            this._showSubmenu(parentEl, subItems, level);
        }, 60);
    }

    private _onSubmenuItemLeave(): void {
        clearTimeout(this._subOpenTimer);
        this._subCloseTimer = setTimeout(() => {
            this._closeSubmenusFromLevel(1);
        }, 150);
    }

    private _onRegularItemEnter(level: number): void {
        clearTimeout(this._subOpenTimer);
        clearTimeout(this._subCloseTimer);
        this._closeSubmenusFromLevel(level + 1);
    }

    private _showSubmenu(parentEl: HTMLElement, subItems: MyContextMenuItem[], level: number): void {
        this._closeSubmenusFromLevel(level);

        const subMenu = document.createElement("div");
        subMenu.className = "my-context-menu my-context-menu--sub";
        subMenu.setAttribute("role", "menu");
        subMenu.tabIndex = -1;

        subMenu.addEventListener("contextmenu", (e) => e.preventDefault());
        subMenu.addEventListener("click", (e) => this.handle_menu_click(e));

        subMenu.addEventListener("mouseenter", () => {
            clearTimeout(this._subCloseTimer);
        });
        subMenu.addEventListener("mouseleave", () => {
            clearTimeout(this._subOpenTimer);
            this._subCloseTimer = setTimeout(() => {
                this._closeSubmenusFromLevel(level);
            }, 150);
        });

        subItems.forEach((subItem, idx) => {
            const el = this._buildItemElement(subItem, idx, level);
            if (el) subMenu.appendChild(el);
        });

        document.body.appendChild(subMenu);
        parentEl.classList.add("is-submenu-open");
        this._activeSubmenus.push({ el: subMenu, level, parentEl });

        subMenu.style.position = "fixed";
        subMenu.style.display = "block";
        subMenu.style.visibility = "hidden";

        requestAnimationFrame(() => {
            if (!subMenu.parentElement) return;
            const parentRect = parentEl.getBoundingClientRect();
            const subWidth = subMenu.offsetWidth || 220;
            const subHeight = subMenu.offsetHeight || 150;
            const pad = 6;

            let left = parentRect.right + 2;
            if (left + subWidth > window.innerWidth - pad) {
                left = parentRect.left - subWidth - 2;
                if (left < pad) {
                    left = Math.max(pad, window.innerWidth - subWidth - pad);
                }
            }

            let top = parentRect.top - 4;
            if (top + subHeight > window.innerHeight - pad) {
                top = Math.max(pad, window.innerHeight - subHeight - pad);
            }

            subMenu.style.left = `${left}px`;
            subMenu.style.top = `${top}px`;
            subMenu.style.visibility = "visible";
        });
    }

    private _closeSubmenusFromLevel(level: number): void {
        const remaining: { el: HTMLElement; level: number; parentEl: HTMLElement }[] = [];
        for (const sub of this._activeSubmenus) {
            if (sub.level >= level) {
                sub.parentEl.classList.remove("is-submenu-open");
                sub.el.remove();
            } else {
                remaining.push(sub);
            }
        }
        this._activeSubmenus = remaining;
    }

    public create_menu_items(): void {
        if (!this.items || !this.items.length || !this.menu) {
            return;
        }

        this.items.forEach((item, index) => {
            const el = this._buildItemElement(item, index, 0);
            if (el) {
                this.menu!.appendChild(el);
            }
        });
    }

    public bind_events(): void {
        if (typeof document === "undefined" || typeof window === "undefined") return;
        this.unbind_events();

        this._docPointerDownHandler = (event: Event) => {
            if (!this.menu || this.menu.style.display !== "block") return;
            const target = event.target as Node | null;
            if (target && this.menu.contains(target)) return;
            if (target && this._activeSubmenus.some((s) => s.el.contains(target))) return;
            this.hide_menu();
        };

        this._docKeyDownHandler = (event: KeyboardEvent) => {
            if (event.key === "Escape" && this.menu && this.menu.style.display === "block") {
                this.hide_menu();
            }
        };

        this._winScrollResizeHandler = () => {
            if (this.menu && this.menu.style.display === "block") {
                this.hide_menu();
            }
        };

        document.addEventListener("pointerdown", this._docPointerDownHandler, true);
        document.addEventListener("keydown", this._docKeyDownHandler, true);
        window.addEventListener("resize", this._winScrollResizeHandler);
        window.addEventListener("scroll", this._winScrollResizeHandler, true);
    }

    public unbind_events(): void {
        if (typeof document !== "undefined") {
            if (this._docPointerDownHandler) {
                document.removeEventListener("pointerdown", this._docPointerDownHandler, true);
                this._docPointerDownHandler = null;
            }
            if (this._docKeyDownHandler) {
                document.removeEventListener("keydown", this._docKeyDownHandler, true);
                this._docKeyDownHandler = null;
            }
        }
        if (typeof window !== "undefined" && this._winScrollResizeHandler) {
            window.removeEventListener("resize", this._winScrollResizeHandler);
            window.removeEventListener("scroll", this._winScrollResizeHandler, true);
            this._winScrollResizeHandler = null;
        }
    }

    public handle_context_menu(event: any): void {
        event.preventDefault();

        if (this.on_context_menu) {
            this.on_context_menu(event);
        }

        this.show_menu(event, {});
    }

    public handle_menu_click(event: Event): void {
        const target = event.target as HTMLElement | null;
        const menuItemEl = target?.closest?.(".my-context-menu__item") as HTMLElement | null;
        if (!menuItemEl) return;

        if (menuItemEl.classList.contains("is-disabled") || menuItemEl.classList.contains("has-submenu")) {
            return;
        }

        const selectedItem =
            (menuItemEl as any).__menuItem ||
            (() => {
                const itemIdx = Number(menuItemEl.dataset.itemIndex);
                const action = menuItemEl.dataset.action;
                return Number.isFinite(itemIdx) && this.items[itemIdx]
                    ? this.items[itemIdx]
                    : (this.items || []).find((item) => item.action === action);
            })();

        if (selectedItem?.disabled) return;

        this.hide_menu();

        const handler = selectedItem?.on_click || selectedItem?.onClick;
        if (typeof handler === "function") {
            handler(event);
        }
    }

    public set_menu(options: MyContextMenuOptions = {}): void {
        if (options.title !== undefined) {
            this.title = options.title;
        }

        if (options.items !== undefined) {
            this.items = options.items;
        }

        if (this.menu) {
            this.menu.innerHTML = "";
            if (options.width !== undefined) {
                this.menu.style.width =
                    typeof options.width === "number" ? `${options.width}px` : String(options.width);
            } else {
                this.menu.style.width = "";
            }

            if (this.title) {
                this.create_title();
            }

            this.create_menu_items();
        }
    }

    public show_menu(e: MyMenuEvent, options: MyContextMenuOptions = {}): void {
        if (!this.menu) {
            this.create_menu();
        }
        if (!this.menu) return;

        this.set_menu(options);

        const clientX =
            typeof e?.clientX === "number"
                ? e.clientX
                : typeof e?.pageX === "number"
                ? e.pageX - (window.scrollX || 0)
                : 0;
        const clientY =
            typeof e?.clientY === "number"
                ? e.clientY
                : typeof e?.pageY === "number"
                ? e.pageY - (window.scrollY || 0)
                : 0;

        this.menu.style.position = "fixed";
        this.menu.style.left = "0px";
        this.menu.style.top = "0px";
        this.menu.style.display = "block";
        this.menu.focus({ preventScroll: true });

        requestAnimationFrame(() => {
            if (!this.menu || this.menu.style.display !== "block") return;
            const menuWidth = this.menu.offsetWidth;
            const menuHeight = this.menu.offsetHeight;
            const pad = 8;

            const maxX = window.innerWidth - menuWidth - pad;
            const maxY = window.innerHeight - menuHeight - pad;

            const posX = Math.max(pad, Math.min(clientX, maxX));
            const posY = Math.max(pad, Math.min(clientY, maxY));

            this.menu.style.left = `${posX}px`;
            this.menu.style.top = `${posY}px`;
        });
    }

    public hide_menu(): void {
        clearTimeout(this._subOpenTimer);
        clearTimeout(this._subCloseTimer);
        this._closeSubmenusFromLevel(0);
        if (!this.menu) return;
        this.menu.style.display = "none";
    }

    public remove_menu(): void {
        clearTimeout(this._subOpenTimer);
        clearTimeout(this._subCloseTimer);
        this._closeSubmenusFromLevel(0);
        if (!this.menu) return;
        const menu = this.menu;
        this.menu = null;
        menu.remove();
    }

    public destroy(): void {
        this.unbind_events();
        this.remove_menu();
        this.items = [];
    }

    public add_item(item: MyContextMenuItem): void {
        if (!this.items) {
            this.items = [];
        }
        this.items.push(item);

        if (this.menu) {
            const el = this._buildItemElement(item, this.items.length - 1);
            if (el) {
                this.menu.appendChild(el);
            }
        }
    }

    public clear_items(): void {
        this.items = [];

        if (!this.menu) return;
        this.menu
            .querySelectorAll(".my-context-menu__item, .my-context-menu__separator")
            .forEach((item) => item.remove());
    }
}

declare global {
    interface Window {
        MyContextMenu?: typeof MyContextMenu;
        ditech?: any;
    }
}

if (typeof window !== "undefined") {
    try {
        Object.defineProperty(window, "MyContextMenu", {
            value: MyContextMenu,
            writable: true,
            configurable: true,
            enumerable: true,
        });
    } catch {
        (window as any).MyContextMenu = MyContextMenu;
    }

    window.ditech = window.ditech || {};
    window.ditech.ui = window.ditech.ui || {};
    window.ditech.ui.MyContextMenu = MyContextMenu;
}

export default MyContextMenu;
