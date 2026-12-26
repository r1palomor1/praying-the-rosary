import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Copy, X, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isSharedPlayer, switchPlayer } from '../engine/engineVersion';
import { useFrontWindow } from './ui/windowLayer';
import './DebugPanel.css';

interface LogEntry {
    timestamp: string;
    message: string;
    type: 'log' | 'error' | 'warn';
}

const MAX_LOGS = 200;

export function DebugPanel() {
    const { debugOpen, setDebugOpen } = useApp();
    const frontWindow = useFrontWindow();
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [copySuccess, setCopySuccess] = useState(false);

    useEffect(() => {
        // Intercept console methods
        const originalLog = console.log;
        const originalError = console.error;
        const originalWarn = console.warn;

        console.log = (...args: any[]) => {
            originalLog(...args);
            addLog('log', args.join(' '));
        };

        console.error = (...args: any[]) => {
            originalError(...args);
            addLog('error', args.join(' '));
        };

        console.warn = (...args: any[]) => {
            originalWarn(...args);
            addLog('warn', args.join(' '));
        };

        return () => {
            console.log = originalLog;
            console.error = originalError;
            console.warn = originalWarn;
        };
    }, []);

    const addLog = (type: 'log' | 'error' | 'warn', message: string) => {
        const timestamp = new Date().toLocaleTimeString();
        setLogs(prev => [...prev, { timestamp, message, type }].slice(-MAX_LOGS));
    };

    const copyLogs = async () => {
        const text = logs.map(l => `[${l.timestamp}] ${l.type.toUpperCase()}: ${l.message}`).join('\n');
        await navigator.clipboard.writeText(text);
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
    };

    const clearLogs = () => {
        setLogs([]);
    };

    if (!debugOpen) return null;

    // It is opened from Settings, and has to be in front of it
    return createPortal(
        <div className="debug-panel">
            <div className="debug-header">
                <h3>Debug Console</h3>
                <label className="debug-switch">
                    <input
                        type="checkbox"
                        checked={isSharedPlayer}
                        onChange={(event) => {
                            switchPlayer(event.target.checked);
                            window.location.reload();
                        }}
                    />
                    New prayer player
                </label>
                <div className="debug-actions">
                    <button onClick={copyLogs} title="Copy logs">
                        <Copy size={16} />
                        {copySuccess && <span className="copy-success">✓</span>}
                    </button>
                    <button onClick={clearLogs} title="Clear logs">
                        <Trash2 size={16} />
                    </button>
                    <button onClick={() => setDebugOpen(false)} title="Close">
                        <X size={16} />
                    </button>
                </div>
            </div>
            <div className="debug-logs">
                {logs.length === 0 ? (
                    <div className="debug-empty">No logs yet</div>
                ) : (
                    logs.map((log, i) => (
                        <div key={i} className={`debug-log debug-${log.type}`}>
                            <span className="debug-time">{log.timestamp}</span>
                            <span className="debug-message">{log.message}</span>
                        </div>
                    ))
                )}
            </div>
        </div>,
        frontWindow ?? document.body
    );
}
