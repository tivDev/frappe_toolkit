export type EasyDialogSize = 'sm' | 'md' | 'lg' | 'xl' | 'fullscreen' | 'full' | string;
export type EasyDialogPosition = 'top' | 'middle' | 'bottom' | 'center' | string;
export type EasyDialogIcon = 'info' | 'warning' | 'danger' | 'success' | string | null;
export type EasyDialogButtonStyle = 'primary' | 'secondary' | 'danger' | string;

export interface EasyDialogButton {
    text: string;
    style?: EasyDialogButtonStyle;
    onClick?: (instance: any) => void;
    className?: string;
}

export interface EasyDialogOptions {
    title?: string;
    content?: string | HTMLElement;
    icon?: EasyDialogIcon;
    size?: EasyDialogSize;
    position?: EasyDialogPosition;
    primaryPosition?: EasyDialogPosition;
    mobilePosition?: EasyDialogPosition;
    closeOnClickOutside?: boolean;
    hideOnClickBody?: boolean;
    closeOnBackdrop?: boolean;
    closeOnEsc?: boolean;
    showCloseButton?: boolean;
    buttons?: EasyDialogButton[];
    onOpen?: (instance: any) => void;
    onClose?: (instance: any) => void;
}

export interface EasyDialogConfirmOptions extends Partial<EasyDialogOptions> {
    cancelText?: string;
    confirmText?: string;
    confirmType?: EasyDialogButtonStyle;
    onCancel?: () => void;
    onConfirm?: () => void;
}

export interface EasyDialogPromptOptions extends Partial<EasyDialogOptions> {
    placeholder?: string;
    defaultValue?: string;
    onSubmit?: (value: string) => void;
}
