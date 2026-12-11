import type {
    EasyDialogSize,
    EasyDialogPosition,
    EasyDialogIcon,
    EasyDialogButton,
    EasyDialogOptions,
    EasyDialogConfirmOptions,
    EasyDialogPromptOptions
} from "./types";

/**
 * =========================================================================
 * EasyDialog Class (Prefix: "easy-")
 * Clean OOP, fully isolated, conflict-free modal dialog component.
 * =========================================================================
 */
export class EasyDialog {
    public static activeModals: EasyDialog[] = [];

    /**
     * Normalize size option
     * Supports: 'sm', 'md', 'lg', 'xl', 'full', 'fullscreen', 'full-screen'
     */
    public static normalizeSize(size?: EasyDialogSize): string {
        if (!size) return 'md';
        const s = String(size).toLowerCase().replace(/[\s_]+/g, '-');
        if (s === 'full' || s === 'fullscreen' || s === 'full-screen') {
            return 'fullscreen';
        }
        if (['sm', 'md', 'lg', 'xl'].includes(s)) {
            return s;
        }
        return 'md';
    }

    /**
     * Normalize position option
     * Supports: 'top', 'middle', 'bottom' (or 'center' -> 'middle')
     */
    public static normalizePosition(pos?: EasyDialogPosition, fallback: string = 'middle'): string {
        if (!pos) return fallback;
        const p = String(pos).toLowerCase().trim();
        if (p === 'top') return 'top';
        if (p === 'bottom') return 'bottom';
        if (p === 'middle' || p === 'center') return 'middle';
        return fallback;
    }

    /**
     * Static Confirm Helper
     */
    public static confirm(options: EasyDialogConfirmOptions = {}): Promise<boolean> {
        return new Promise((resolve) => {
            const modal = new EasyDialog({
                title: options.title || 'Confirm Action',
                content: options.content || 'Are you sure you want to proceed?',
                icon: options.icon || 'warning',
                size: options.size || 'sm',
                position: options.position || 'middle',
                mobilePosition: options.mobilePosition || 'bottom',
                closeOnClickOutside: options.closeOnClickOutside !== undefined
                    ? options.closeOnClickOutside
                    : (options.hideOnClickBody !== undefined ? options.hideOnClickBody : options.closeOnBackdrop),
                closeOnEsc: options.closeOnEsc,
                showCloseButton: options.showCloseButton,
                buttons: [
                    {
                        text: options.cancelText || 'Cancel',
                        style: 'secondary',
                        onClick: (m: EasyDialog) => {
                            m.close();
                            if (typeof options.onCancel === 'function') options.onCancel();
                            resolve(false);
                        }
                    },
                    {
                        text: options.confirmText || 'Confirm',
                        style: options.confirmType || 'primary',
                        onClick: (m: EasyDialog) => {
                            m.close();
                            if (typeof options.onConfirm === 'function') options.onConfirm();
                            resolve(true);
                        }
                    }
                ]
            });
            modal.open();
        });
    }

    /**
     * Static Alert Helper
     */
    public static alert(
        title: string,
        content: string | HTMLElement,
        type: EasyDialogIcon = 'info',
        options: Partial<EasyDialogOptions> = {}
    ): Promise<boolean> {
        return new Promise((resolve) => {
            const modal = new EasyDialog({
                title,
                content,
                icon: type,
                size: options.size || 'md',
                position: options.position || 'middle',
                mobilePosition: options.mobilePosition || 'bottom',
                closeOnClickOutside: options.closeOnClickOutside !== undefined
                    ? options.closeOnClickOutside
                    : (options.hideOnClickBody !== undefined ? options.hideOnClickBody : options.closeOnBackdrop),
                closeOnEsc: options.closeOnEsc,
                showCloseButton: options.showCloseButton !== false,
                buttons: [
                    {
                        text: (options as any).buttonText || 'OK',
                        style: 'primary',
                        onClick: (m: EasyDialog) => {
                            m.close();
                            resolve(true);
                        }
                    }
                ]
            });
            modal.open();
        });
    }

    /**
     * Static Prompt Helper
     */
    public static prompt(options: EasyDialogPromptOptions = {}): Promise<string | null> {
        return new Promise((resolve) => {
            const inputId = `easy-modal-prompt-input-${Date.now()}`;
            const content = `
                <div>${options.content || 'Please enter a value:'}</div>
                <input type="text" id="${inputId}" class="easy-modal-input" placeholder="${options.placeholder || ''}" value="${options.defaultValue || ''}">
            `;

            const modal = new EasyDialog({
                title: options.title || 'Input Required',
                content: content,
                icon: options.icon || 'info',
                size: options.size || 'sm',
                position: options.position || 'middle',
                mobilePosition: options.mobilePosition || 'bottom',
                closeOnClickOutside: options.closeOnClickOutside !== undefined
                    ? options.closeOnClickOutside
                    : (options.hideOnClickBody !== undefined ? options.hideOnClickBody : options.closeOnBackdrop),
                buttons: [
                    {
                        text: 'Cancel',
                        style: 'secondary',
                        onClick: (m: EasyDialog) => {
                            m.close();
                            resolve(null);
                        }
                    },
                    {
                        text: 'Submit',
                        style: 'primary',
                        onClick: (m: EasyDialog) => {
                            const input = document.getElementById(inputId) as HTMLInputElement | null;
                            const value = input ? input.value : '';
                            m.close();
                            if (typeof options.onSubmit === 'function') options.onSubmit(value);
                            resolve(value);
                        }
                    }
                ]
            });

            modal.open();
            setTimeout(() => {
                const el = document.getElementById(inputId) as HTMLInputElement | null;
                if (el) el.focus();
            }, 150);
        });
    }

    public title: string;
    public content: string | HTMLElement;
    public icon: EasyDialogIcon;
    public size: string;
    public position: string;
    public mobilePosition: string;
    public closeOnClickOutside: boolean;
    public closeOnEsc: boolean;
    public showCloseButton: boolean;
    public buttons: EasyDialogButton[];
    public onOpen: ((instance: EasyDialog) => void) | null;
    public onClose: ((instance: EasyDialog) => void) | null;

    public backdrop: HTMLElement | null = null;
    public dialog: HTMLElement | null = null;
    public bodyEl: HTMLElement | null = null;
    public titleEl: HTMLElement | null = null;

    private _keydownHandler: (e: KeyboardEvent) => void;

    constructor(options: EasyDialogOptions = {}) {
        this.title = options.title || '';
        this.content = options.content || '';
        this.icon = options.icon || null;
        this.size = EasyDialog.normalizeSize(options.size || 'md');

        // Primary (Desktop) and Mobile Positions
        this.position = EasyDialog.normalizePosition(options.position || options.primaryPosition, 'middle');
        this.mobilePosition = EasyDialog.normalizePosition(options.mobilePosition, 'bottom');

        // Configuration for hiding on clicking outside / body / backdrop
        if (options.closeOnClickOutside !== undefined) {
            this.closeOnClickOutside = Boolean(options.closeOnClickOutside);
        } else if (options.hideOnClickBody !== undefined) {
            this.closeOnClickOutside = Boolean(options.hideOnClickBody);
        } else if (options.closeOnBackdrop !== undefined) {
            this.closeOnClickOutside = Boolean(options.closeOnBackdrop);
        } else {
            this.closeOnClickOutside = true;
        }

        this.closeOnEsc = options.closeOnEsc !== false;
        this.showCloseButton = options.showCloseButton !== false;
        this.buttons = options.buttons || [];
        this.onOpen = options.onOpen || null;
        this.onClose = options.onClose || null;

        this._keydownHandler = this._handleKeydown.bind(this);
        this._buildDOM();
    }

    /**
     * Internal DOM creation using namespaced "easy-" CSS classes
     */
    private _buildDOM(): void {
        this.backdrop = document.createElement('div');
        this.backdrop.className = `easy-modal-backdrop easy-modal-pos-desktop-${this.position} easy-modal-pos-mobile-${this.mobilePosition}`;
        if (this.size === 'fullscreen') {
            this.backdrop.classList.add('easy-modal-is-fullscreen');
        }
        this.backdrop.setAttribute('role', 'dialog');
        this.backdrop.setAttribute('aria-modal', 'true');

        this.dialog = document.createElement('div');
        this.dialog.className = `easy-modal-dialog easy-modal-size-${this.size}`;

        // Header
        const header = document.createElement('div');
        header.className = 'easy-modal-header';

        // Optional Icon Badge
        if (this.icon) {
            const iconBadge = document.createElement('div');
            iconBadge.className = `easy-modal-icon-badge easy-modal-icon-${this.icon}`;
            iconBadge.innerHTML = this._getIconSymbol(this.icon);
            header.appendChild(iconBadge);
        }

        // Title Area
        const titleArea = document.createElement('div');
        titleArea.className = 'easy-modal-title-area';

        if (this.title) {
            this.titleEl = document.createElement('h3');
            this.titleEl.className = 'easy-modal-title';
            this.titleEl.textContent = this.title;
            titleArea.appendChild(this.titleEl);
        }
        header.appendChild(titleArea);

        // Close Button
        if (this.showCloseButton) {
            const closeBtn = document.createElement('button');
            closeBtn.className = 'easy-modal-close-btn';
            closeBtn.innerHTML = '&times;';
            closeBtn.type = 'button';
            closeBtn.setAttribute('aria-label', 'Close');
            closeBtn.addEventListener('click', () => this.close());
            header.appendChild(closeBtn);
        }

        this.dialog.appendChild(header);

        // Body
        this.bodyEl = document.createElement('div');
        this.bodyEl.className = 'easy-modal-body';
        this._setContent(this.content);
        this.dialog.appendChild(this.bodyEl);

        // Footer & Buttons
        if (this.buttons && this.buttons.length > 0) {
            const footer = document.createElement('div');
            footer.className = 'easy-modal-footer';

            this.buttons.forEach((btnConfig) => {
                const btn = document.createElement('button');
                const styleClass = btnConfig.style ? `easy-modal-btn-${btnConfig.style}` : 'easy-modal-btn-secondary';
                btn.className = `easy-modal-btn ${styleClass} ${btnConfig.className || ''}`.trim();
                btn.textContent = btnConfig.text || 'Button';
                btn.type = 'button';

                btn.addEventListener('click', () => {
                    if (typeof btnConfig.onClick === 'function') {
                        btnConfig.onClick(this);
                    } else {
                        this.close();
                    }
                });

                footer.appendChild(btn);
            });

            this.dialog.appendChild(footer);
        }

        this.backdrop.appendChild(this.dialog);

        // Backdrop / Body click handler
        this.backdrop.addEventListener('click', (e) => {
            if (e.target === this.backdrop) {
                if (this.closeOnClickOutside) {
                    this.close();
                } else {
                    this._triggerShake();
                }
            }
        });
    }

    /**
     * Visual feedback when clicking outside a non-dismissible modal
     */
    private _triggerShake(): void {
        if (!this.dialog || this.size === 'fullscreen') return;
        this.dialog.classList.remove('easy-modal-shake');
        void this.dialog.offsetWidth;
        this.dialog.classList.add('easy-modal-shake');
    }

    private _getIconSymbol(icon: string): string {
        switch (icon) {
            case 'danger': return '✕';
            case 'warning': return '⚠';
            case 'success': return '✓';
            case 'info': return 'ℹ';
            default: return icon;
        }
    }

    private _setContent(content: string | HTMLElement): void {
        if (!this.bodyEl) return;
        if (content instanceof HTMLElement) {
            this.bodyEl.innerHTML = '';
            this.bodyEl.appendChild(content);
        } else {
            this.bodyEl.innerHTML = content;
        }
    }

    private _handleKeydown(e: KeyboardEvent): void {
        if (e.key === 'Escape') {
            if (this.closeOnEsc) {
                this.close();
            } else {
                this._triggerShake();
            }
        }
    }

    /**
     * Open the modal
     */
    public open(): this {
        if (!this.backdrop) return this;

        if (!document.body.contains(this.backdrop)) {
            document.body.appendChild(this.backdrop);
        }

        document.body.style.overflow = 'hidden';

        requestAnimationFrame(() => {
            if (this.backdrop) {
                this.backdrop.classList.add('easy-modal-is-open');
            }
        });

        document.addEventListener('keydown', this._keydownHandler);

        EasyDialog.activeModals.push(this);

        if (typeof this.onOpen === 'function') {
            this.onOpen(this);
        }

        return this;
    }

    /**
     * Close the modal
     */
    public close(): this {
        if (!this.backdrop) return this;

        this.backdrop.classList.remove('easy-modal-is-open');
        document.removeEventListener('keydown', this._keydownHandler);

        setTimeout(() => {
            if (this.backdrop && this.backdrop.parentNode) {
                this.backdrop.parentNode.removeChild(this.backdrop);
            }

            EasyDialog.activeModals = EasyDialog.activeModals.filter(m => m !== this);
            if (EasyDialog.activeModals.length === 0) {
                document.body.style.overflow = '';
            }

            if (typeof this.onClose === 'function') {
                this.onClose(this);
            }
        }, 250);

        return this;
    }

    /**
     * Update content dynamically
     */
    public setContent(content: string | HTMLElement): this {
        this.content = content;
        this._setContent(content);
        return this;
    }

    /**
     * Update title dynamically
     */
    public setTitle(title: string): this {
        this.title = title;
        if (this.titleEl) {
            this.titleEl.textContent = title;
        }
        return this;
    }

    /**
     * Destroy instance completely
     */
    public destroy(): void {
        this.close();
    }
}

// Global Window & Frappe Exposure
declare global {
    interface Window {
        EasyDialog: typeof EasyDialog;
        easy_dialog: typeof EasyDialog;
    }
}

try {
    Object.defineProperty(window, 'EasyDialog', {
        value: EasyDialog,
        writable: true,
        configurable: true,
        enumerable: true
    });
    Object.defineProperty(window, 'easy_dialog', {
        value: EasyDialog,
        writable: true,
        configurable: true,
        enumerable: true
    });
} catch {
    (window as any).EasyDialog = EasyDialog;
    (window as any).easy_dialog = EasyDialog;
}

if (typeof (window as any).frappe !== 'undefined') {
    (window as any).frappe.EasyDialog = EasyDialog;
    (window as any).frappe.easy_dialog = EasyDialog;
}

export * from "./types";
export default EasyDialog;
