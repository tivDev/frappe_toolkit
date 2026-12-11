export interface MyContextMenuItem {
    label?: string;
    action?: string;
    class?: string;
    icon?: string;
    shortcut?: string;
    title?: string;
    disabled?: boolean;
    divider?: boolean;
    separator?: boolean;
    hidden?: boolean;
    submenu?: MyContextMenuItem[];
    items?: MyContextMenuItem[];
    on_click?: (event?: any) => void;
    onClick?: (event?: any) => void;
    [key: string]: any;
}

export interface MyContextMenuOptions {
    title?: string;
    items?: MyContextMenuItem[];
    width?: number | string;
}

export type MyMenuEvent = MouseEvent | { pageX?: number; pageY?: number; clientX?: number; clientY?: number } | any;

export interface MyContextMenuLike {
    target?: HTMLElement | null;
    title?: string;
    items?: MyContextMenuItem[];
    on_context_menu?: ((event: any) => void) | null;
    menu: HTMLElement | null;
    [key: string]: any;
}
