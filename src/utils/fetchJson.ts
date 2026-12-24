/** Gets JSON, and gives up after `limitMs`: a request that never ends must not leave anyone waiting. */
export async function fetchJson<T>(url: string, limitMs: number): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limitMs);
    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`${url} answered with status ${response.status}`);
        return (await response.json()) as T;
    } finally {
        clearTimeout(timer);
    }
}
