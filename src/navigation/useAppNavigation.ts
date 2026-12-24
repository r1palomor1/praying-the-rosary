import { useEffect, useState } from 'react';
import { connectNavigation, setNavigationRules, startNavigation, type NavigationRules } from './appHistory';
import type { AppScreen } from './screens';

/** The screen that is open. Use `navigate`, `goBackTo` and `finishAt` from appHistory to change it. */
export function useAppNavigation(rules: NavigationRules, needsLanguage: boolean): AppScreen {
    const [screen, setScreen] = useState<AppScreen>(() => startNavigation(rules, needsLanguage));

    useEffect(() => connectNavigation(setScreen), []);
    useEffect(() => setNavigationRules(rules), [rules]);

    return screen;
}
