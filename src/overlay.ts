import { button } from './visual';

/** Place a popover alongside its anchor or above/below it when space is limited.
 * @param anchor Visible status or badge.
 * @param layer Open top-layer element.
 */
function position(anchor: HTMLElement, layer: HTMLElement) {
    const rect = anchor.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const w = layer.offsetWidth;
    const h = layer.offsetHeight;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const gap = 14;
    const right = width - rect.right;
    const beside = Math.max(right, rect.left) >= w + gap + 10;
    let left = Math.max(10, Math.min(width - w - 10, x - w / 2));
    let top = Math.max(10, Math.min(height - h - 10, y - h / 2));

    if (rect.bottom < 0 || rect.top > height) {
        layer.style.removeProperty('--available');
        delete layer.dataset.arrow;
    } else if (beside) {
        layer.style.removeProperty('--available');
        const after = right >= rect.left;
        left = after ? rect.right + gap : rect.left - gap - w;
        layer.dataset.arrow = after ? 'left' : 'right';
    } else {
        const below = height - rect.bottom >= rect.top;
        const space = (below ? height - rect.bottom : rect.top) - gap - 10;
        if (space >= 230) {
            layer.style.setProperty('--available', space + 'px');
            top = below ? rect.bottom + gap : rect.top - gap - layer.offsetHeight;
            layer.dataset.arrow = below ? 'top' : 'bottom';
        } else {
            layer.style.removeProperty('--available');
            delete layer.dataset.arrow;
        }
    }

    layer.style.left = left + 'px';
    layer.style.top = top + 'px';
    layer.style.setProperty(
        '--tip',
        Math.max(22, Math.min((beside ? h : w) - 22, beside ? y - top : x - left)) + 'px',
    );
}

/** Present the active task in a native modal or an anchored desktop popover.
 * @param root Widget containing the anchor.
 * @param panel Rendered task controls.
 * @param label Localised close label.
 * @param dismiss Cancel the attempt.
 * @returns Cleanup for completion, cancellation or unmount.
 */
export function openOverlay(root: HTMLElement, panel: HTMLElement, label: string, dismiss: () => void) {
    const modal =
        root.dataset.appearance === 'invisible' ||
        window.matchMedia('(max-width: 640px)').matches ||
        !('showPopover' in HTMLElement.prototype);
    const layer = document.createElement(modal ? 'dialog' : 'div');
    const close = button('×');
    const controller = new AbortController();
    const { signal } = controller;

    layer.className = 'void-layer';
    layer.setAttribute('aria-label', panel.querySelector('strong')?.textContent ?? '');
    close.className = 'void-close';
    close.setAttribute('aria-label', label);
    close.addEventListener('click', dismiss, { signal });
    layer.append(panel, close);
    root.append(layer);

    let observer: ResizeObserver | undefined;
    if (layer instanceof HTMLDialogElement) {
        layer.addEventListener('cancel', dismiss, { signal });
        layer.showModal();
    } else {
        layer.setAttribute('role', 'dialog');
        layer.setAttribute('popover', 'auto');
        /** Keep cancellation in sync with native Escape and outside clicks. */
        layer.addEventListener(
            'toggle',
            () => {
                if (!layer.matches(':popover-open')) {
                    dismiss();
                }
            },
            { signal },
        );
        layer.showPopover();

        /** Re-anchor when images load or the viewport changes. */
        const update = () => {
            if (!signal.aborted) {
                position(root, layer);
            }
        };
        observer = new ResizeObserver(update);
        observer.observe(layer);
        observer.observe(root);
        window.addEventListener('resize', update, { signal });
        window.addEventListener('scroll', update, { signal, capture: true });
        update();
    }
    panel.querySelector<HTMLElement>('input,button')?.focus({ preventScroll: true });

    /** Release the top layer before restoring the empty panel to its widget. */
    return () => {
        controller.abort();
        observer?.disconnect();
        if (layer instanceof HTMLDialogElement) {
            layer.close();
        }
        root.append(panel);
        layer.remove();
    };
}
