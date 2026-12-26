import React, { createContext, useContext, useState, useCallback, useEffect, type ReactNode, useRef } from 'react';
import { createPortal } from 'react-dom';
import '../components/Toast.css';
import { Check, Info } from 'lucide-react';
import { useFrontWindow } from '../components/ui/windowLayer';
import { useInUse } from '../pwa/inUse';
import { STORAGE_FULL_EVENT } from '../data-safety/safeStorage';
import { useApp } from './AppContext';

export type ToastType = 'success' | 'info';

interface Toast {
    id: number;
    message: string;
    type: ToastType;
    isExiting?: boolean;
    action?: ToastAction;
}

/** A button in the message, such as Undo. Tapping it also closes the message. */
export interface ToastAction {
    label: string;
    onClick: () => void;
}

interface ToastContextType {
    showToast: (message: string, type?: ToastType, durationMs?: number, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = () => {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
};

/** Tells the person when something could not be saved because storage is full. Shows nothing otherwise. */
function StorageFullWarning({ showToast }: ToastContextType) {
    const { language } = useApp();

    useEffect(() => {
        const warn = () => showToast(
            language === 'es'
                ? 'El almacenamiento del teléfono para esta app está lleno. Exporta una copia de seguridad en Configuración.'
                : "Your phone's storage for this app is full. Export a backup in Settings.",
            'info',
            10000
        );
        window.addEventListener(STORAGE_FULL_EVENT, warn);
        return () => window.removeEventListener(STORAGE_FULL_EVENT, warn);
    }, [language, showToast]);

    return null;
}

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const toastIdCounter = useRef(0);
    const frontWindow = useFrontWindow();
    // An update would take the Undo button away
    useInUse(toasts.some((toast) => toast.action));

    const removeToast = useCallback((id: number) => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, []);

    const showToast = useCallback((message: string, type: ToastType = 'info', durationMs: number = 2000, action?: ToastAction) => {
        const id = toastIdCounter.current++;
        const newToast: Toast = { id, message, type, action };

        setToasts((prev) => [...prev, newToast]);

        // Trigger exit animation before removing
        setTimeout(() => {
            setToasts((prev) =>
                prev.map((t) => (t.id === id ? { ...t, isExiting: true } : t))
            );
            // Remove from DOM after animation completes
            setTimeout(() => {
                removeToast(id);
            }, 300); // Matches CSS animation duration
        }, durationMs); // Duration to show toast
    }, [removeToast]);

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <StorageFullWarning showToast={showToast} />
            {createPortal(<div className="toast-container">
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        className={`toast-message ${toast.type} ${toast.action ? 'toast-with-action' : ''} ${toast.isExiting ? 'toast-exit' : ''}`}
                        role={toast.action && 'status'}
                    >
                        <div className="toast-icon">
                            {toast.type === 'success' ? <Check size={16} /> : <Info size={16} />}
                        </div>
                        {toast.message}
                        {toast.action && (
                            <button
                                className="toast-action"
                                onClick={() => {
                                    toast.action?.onClick();
                                    removeToast(toast.id);
                                }}
                            >
                                {toast.action.label}
                            </button>
                        )}
                    </div>
                ))}
            </div>, frontWindow ?? document.body)}
        </ToastContext.Provider>
    );
};
