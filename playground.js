// SPDX-License-Identifier: BSD-3-Clause
// This script only runs on the hosted WebKit playground.
function startPreview(programs, fallback) {
    const worker = new Worker('preview.js', {type: 'module'});
    const pending = new Map();
    const cache = new Map();
    const warm = new Set(programs);
    let busy = true;

    function next() {
        if (busy) return;
        // Only queue one job. New edits supersede pending work and take
        // precedence over preparing the remaining example buttons.
        const text = pending.values().next().value ?? warm.values().next().value;
        if (text === undefined) return;
        busy = true;
        warm.delete(text);
        worker.postMessage(text);
    }

    function render(target, text, svg) {
        const copy = document.createElement('span');
        copy.textContent = text;
        target.replaceChildren(svg.cloneNode(true), copy);
        target.removeAttribute('aria-busy');
    }

    worker.onerror = () => {
        worker.terminate();
        fallback();
    };
    worker.onmessage = ({data}) => {
        busy = false;
        if (data !== 'ready') {
            const {text, glyphs, width, height, upem} = data;
            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('aria-hidden', 'true');
            svg.setAttribute('viewBox', [0, 0, width, height].join(' '));
            svg.setAttribute('width', width / upem + 'em');
            svg.setAttribute('height', height / upem + 'em');
            for (const [d, x, y] of glyphs) {
                const path = document.createElementNS(ns, 'path');
                path.setAttribute('d', d);
                path.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(1 -1)');
                svg.append(path);
            }
            if (programs.includes(text)) cache.set(text, svg);
            for (const [target, wanted] of pending) {
                if (text !== wanted) continue;
                pending.delete(target);
                render(target, text, svg);
            }
        }
        next();
    };

    return (target, text) => {
        pending.delete(target);
        if (cache.has(text)) return render(target, text, cache.get(text));
        target.replaceChildren();
        target.setAttribute('aria-busy', 'true');
        pending.set(target, text);
        next();
    };
}
