import { useEffect, useRef } from 'react';
import { prepare, settle } from '../shader';

/**
 * Full-quad fragment shader. `frag` and `frame` must be module-level constants.
 * frame(set, { time, width, height, pointer, still, canvas }) sets uniforms each frame;
 * returning false skips the draw. `quality` caps the pixel ratio. Without WebGL the canvas stays empty and CSS stands in.
 */
export default function ShaderCanvas({ frag, frame, image, quality = 1, className }) {
    const ref = useRef(null);

    useEffect(() => {
        const host = ref.current;
        const entry = prepare(frag);
        if (!entry) return;
        const { canvas, gl, program, locations } = entry;
        canvas.className = className;
        canvas.style.cssText = 'opacity: 0; transition: opacity .5s';
        delete canvas.dataset.plain;
        host.append(canvas);

        const set = (name, ...values) => {
            locations[name] ??= gl.getUniformLocation(program, name);
            gl[`uniform${values.length}f`](locations[name], ...values);
        };

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        const pointer = { x: -1e4, y: -1e4, tx: -1e4, ty: -1e4 };
        let scale = Math.min(window.devicePixelRatio || 1, quality);
        let visible = true;
        let id = 0;
        let last = 0;
        let time = 0;
        let slow = 0;
        let moved = true;

        const draw = (now) => {
            id = 0;
            if (!settle(entry)) return entry.failed ? undefined : request();
            last ||= now;
            // 30 fps is plenty for a sky, but anything pinned to the page must keep up with scrolling.
            if (!moved && now - last < 30) return request();
            moved = false;
            const delta = Math.min(now - last, 100);
            last = now;
            const still = reduced.matches;
            time = still ? 8 : time + delta / 1000;

            // Sustained slow frames: render fewer pixels rather than drop frames.
            slow = delta > 45 ? slow + 1 : Math.max(0, slow - 1);
            if (slow > 20 && scale > .4) { scale *= .75; slow = 0; }

            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            const w = Math.round(width * scale);
            const h = Math.round(height * scale);
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
                gl.viewport(0, 0, w, h);
            }
            const ease = still || pointer.x < -9e3 ? 1 : 1 - Math.exp(-delta / 90);
            pointer.x += (pointer.tx - pointer.x) * ease;
            pointer.y += (pointer.ty - pointer.y) * ease;

            set('uRes', w, h);
            set('uScale', scale);
            set('uTime', time);
            if (entry.picture) set('uImage', entry.picture.width, entry.picture.height);
            if ((entry.picture || !image) && w && h && frame(set, { time, width, height, pointer, still, canvas }) !== false) {
                gl.drawArrays(gl.TRIANGLES, 0, 3);
                canvas.style.opacity = 1;
            }
            if (!still) request();
        };
        const request = () => { if (!id && visible) id = requestAnimationFrame(draw); };
        const follow = () => { moved = true; request(); };
        const move = (event) => { pointer.tx = event.clientX; pointer.ty = event.clientY; };

        if (image && !entry.picture) {
            const file = new Image();
            file.onload = () => {
                gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, file);
                for (const key of ['TEXTURE_WRAP_S', 'TEXTURE_WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl[key], gl.CLAMP_TO_EDGE);
                for (const key of ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl[key], gl.LINEAR);
                entry.picture = file;
                request();
            };
            file.src = image;
        }

        const onScreen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; request(); });
        onScreen.observe(canvas);
        window.addEventListener('pointermove', move, { passive: true });
        window.addEventListener('scroll', follow, { passive: true });
        window.addEventListener('resize', request, { passive: true });
        reduced.addEventListener('change', request);
        request();
        return () => {
            visible = false;
            cancelAnimationFrame(id);
            onScreen.disconnect();
            window.removeEventListener('pointermove', move);
            window.removeEventListener('scroll', follow);
            window.removeEventListener('resize', request);
            reduced.removeEventListener('change', request);
            canvas.remove();
            canvas.width = canvas.height = 1;
        };
    }, [frag, frame, image, quality, className]);

    return <div ref={ref} style={{ display: 'contents' }} aria-hidden="true" />;
}
