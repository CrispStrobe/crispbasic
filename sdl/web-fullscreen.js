// SPDX-License-Identifier: BSD-3-Clause
// Keep the fullscreen container and its listener with this SDL instance.
addToLibrary({
    $crispFullscreen: null,
    $crispReleaseFullscreen__deps: ['$Browser', '$crispFullscreen'],
    $crispReleaseFullscreen: function() {
        if (!crispFullscreen) return;
        const {canvas, container, onChange} = crispFullscreen;
        crispFullscreen = null;
        container.removeEventListener('fullscreenchange', onChange);
        if (canvas.parentNode === container) container.before(canvas);
        container.remove();
        if (Browser.isFullscreen) {
            Browser.isFullscreen = false;
            Browser.updateCanvasDimensions(canvas);
            Module['onFullScreen']?.(false);
            Module['onFullscreen']?.(false);
        }
    },
    $crispSetFullscreen__deps: ['$Browser', '$crispFullscreen', '$crispReleaseFullscreen'],
    $crispSetFullscreen: function(flag) {
        if (!flag) {
            if (crispFullscreen && document.fullscreenElement === crispFullscreen.container)
                document.exitFullscreen().catch(() => {});
            else crispReleaseFullscreen();
            return;
        }
        const canvas = Module['canvas'];
        if (crispFullscreen || !canvas?.parentNode || !document.fullscreenEnabled) return;
        const container = document.createElement('div');
        const onChange = () => {
            if (document.fullscreenElement !== container) {
                crispReleaseFullscreen();
                return;
            }
            Browser.isFullscreen = true;
            Browser.updateCanvasDimensions(canvas);
            canvas.requestPointerLock?.()?.catch(() => {});
            Module['onFullScreen']?.(true);
            Module['onFullscreen']?.(true);
        };
        canvas.before(container);
        container.appendChild(canvas);
        crispFullscreen = {canvas, container, onChange};
        container.addEventListener('fullscreenchange', onChange);
        container.requestFullscreen().catch(() => {
            if (crispFullscreen?.container === container) crispReleaseFullscreen();
        });
    }
});
