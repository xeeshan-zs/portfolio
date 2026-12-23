const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';

// Shared by every skin. `px` is the fragment position in CSS pixels, y down.
const HEAD = `
precision highp float;
uniform vec2 uRes; uniform float uScale, uTime;
#define px (vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale)
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.; a *= .5; } return v; }
`;

const prepared = new Map();

/**
 * One canvas and program per shader, kept for the life of the page. Heroes call this when their module
 * loads, so a skin that is switched to later is already compiled. Nothing here waits: reading the
 * result early would block the page until the GPU driver is done.
 */
export function prepare(frag) {
    const ready = prepared.get(frag);
    if (ready && !ready.gl.isContextLost()) return ready;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + frag]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const entry = { canvas, gl, program, parallel: gl.getExtension('KHR_parallel_shader_compile'), locations: {}, linked: false, failed: false, picture: null };
    prepared.set(frag, entry);
    const poll = () => { if (!settle(entry) && !entry.failed) setTimeout(poll, 60); };
    setTimeout(poll);
    return entry;
}

// True once the program can draw. The first draw is the slow one on some drivers, so it happens here, at 1px.
export function settle(entry) {
    const { gl, program, parallel } = entry;
    if (entry.linked) return true;
    if (entry.failed || (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))) return false;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        entry.failed = true;
        if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader)));
        return false;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    entry.linked = true;
    return true;
}
