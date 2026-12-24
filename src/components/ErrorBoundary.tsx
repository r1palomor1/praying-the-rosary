import { Component, type ReactNode } from 'react';
import type { Language } from '../types';
import { deviceLanguage, savedLanguage } from '../utils/firstLanguage';
import './ErrorBoundary.css';

interface Props {
    children: ReactNode;
    onGoHome: () => void;
    onPrayRosary: () => void;
    /** Runs once when something has failed, for example to stop the audio. */
    onFailure?: () => void;
}

interface State {
    /** `reloading`: part of the app could not be downloaded, and one new try is on its way. */
    status: 'fine' | 'failed' | 'reloading';
    isDownload: boolean;
}

/** Set before the one automatic reload, so that it cannot go on for ever. Taken away when a screen opens well. */
const RELOADED_FLAG = 'reloaded_after_failed_download';

const FAILED_DOWNLOAD = /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css/i;

const isFailedDownload = (error: unknown) => FAILED_DOWNLOAD.test(error instanceof Error ? error.message : String(error));

function mayReload(): boolean {
    try {
        // Without a connection or a stored copy of the app, a reload would only show the browser's own error page.
        const canLoad = navigator.onLine || Boolean(navigator.serviceWorker?.controller);
        return canLoad && sessionStorage.getItem(RELOADED_FLAG) === null;
    } catch {
        return false;
    }
}

/** Call when a screen has opened well. A later failed download may then reload once again. */
export function forgetReload(): void {
    try {
        sessionStorage.removeItem(RELOADED_FLAG);
    } catch {
        // Nothing was stored then.
    }
}

const texts: Record<Language, { title: string; safe: string; again: string; home: string; rosary: string }> = {
    en: { title: 'Something went wrong on this page.', safe: 'Your prayers are safe.', again: 'Try again', home: 'Go home', rosary: 'Pray the Rosary' },
    es: { title: 'Algo salió mal en esta página.', safe: 'Tus oraciones están a salvo.', again: 'Intentar de nuevo', home: 'Ir al inicio', rosary: 'Rezar el Rosario' },
};

/**
 * Shows a calm message instead of a blank page when something inside it fails.
 * It uses nothing from the rest of the app, because that may be what failed.
 */
export class ErrorBoundary extends Component<Props, State> {
    state: State = { status: 'fine', isDownload: false };

    static getDerivedStateFromError(error: unknown): State {
        const isDownload = isFailedDownload(error);
        return { status: isDownload && mayReload() ? 'reloading' : 'failed', isDownload };
    }

    componentDidCatch(error: unknown) {
        console.error('This page failed:', error);
        if (this.state.status === 'reloading') {
            sessionStorage.setItem(RELOADED_FLAG, 'yes');
            window.location.reload();
            return;
        }
        this.props.onFailure?.();
    }

    /** Another screen gets its own boundary. When the button leads to this same screen, it is tried again. */
    private readonly leave = (go: () => void) => {
        go();
        this.setState({ status: 'fine' });
    };

    private readonly tryAgain = () => {
        // A failed download is remembered until the page is loaded again.
        if (this.state.isDownload) window.location.reload();
        else this.setState({ status: 'fine' });
    };

    render() {
        const { status } = this.state;
        if (status === 'fine') return this.props.children;
        if (status === 'reloading') return <div className="loading-screen"><div className="loading-spinner"></div></div>;

        const language = savedLanguage() ?? deviceLanguage();
        const t = texts[language];
        return (
            <main className="error-screen" role="alert" lang={language}>
                <h1 className="error-screen-title">{t.title}</h1>
                <p className="error-screen-text">{t.safe}</p>
                <div className="error-screen-actions">
                    <button className="error-screen-button error-screen-button-main" onClick={() => this.leave(this.props.onPrayRosary)}>{t.rosary}</button>
                    <button className="error-screen-button" onClick={this.tryAgain}>{t.again}</button>
                    <button className="error-screen-button" onClick={() => this.leave(this.props.onGoHome)}>{t.home}</button>
                </div>
            </main>
        );
    }
}
