export function normHandle(h?: string | null): string {
    return (h || '').trim().replace(/^\$/, '').toLowerCase();
}

export function shouldRecordQuestion(question: string, recordQuestion?: boolean): boolean {
    if (recordQuestion === false) return false;
    const q = (question || '').trim();
    if (!q) return false;
    return !q.startsWith('/');
}
