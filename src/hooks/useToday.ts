import { useEffect, useState } from 'react';
import { localISODate } from '../utils/dates';

/** Today as YYYY-MM-DD, also when the app was left open overnight and is looked at again in the morning. */
export function useToday(): string {
    const [today, setToday] = useState(() => localISODate());
    useEffect(() => {
        const look = () => { if (!document.hidden) setToday(localISODate()); };
        document.addEventListener('visibilitychange', look);
        window.addEventListener('focus', look);
        return () => {
            document.removeEventListener('visibilitychange', look);
            window.removeEventListener('focus', look);
        };
    }, []);
    return today;
}
