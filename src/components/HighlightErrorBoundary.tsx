import { Component, type ReactNode } from 'react';

interface Props {
    children: ReactNode;
    /** The same prayer as plain text. */
    fallback: ReactNode;
}

/**
 * When highlighting the spoken text fails, the prayer goes on with plain text
 * until the screen is left. If that fails too, the screen's own error message shows.
 */
export class HighlightErrorBoundary extends Component<Props, { hasError: boolean }> {
    state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error: unknown) {
        console.error('Highlighting failed, showing plain text:', error);
    }

    render() {
        return this.state.hasError ? this.props.fallback : this.props.children;
    }
}
