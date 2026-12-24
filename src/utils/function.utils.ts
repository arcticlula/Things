/**
 * Delays a call until the caller stops firing for `delay` ms.
 *
 * Used to search while the user types without running a query per keystroke.
 * `cancel` drops a pending call, so an explicit action (Enter, the Search
 * button) can run straight away instead of racing the timer.
 */
export const debounce = <A extends unknown[]>(fn: (...args: A) => void, delay: number) => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const debounced = (...args: A) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
            timer = undefined;
            fn(...args);
        }, delay);
    };

    debounced.cancel = () => {
        if (timer) clearTimeout(timer);
        timer = undefined;
    };

    return debounced;
};
