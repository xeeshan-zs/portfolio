import { ArrowUpRight } from 'lucide-react';
import portrait from '../assets/portrait.webp';
import ShaderCanvas from './ShaderCanvas';
import { prepare } from '../shader';
import '../comet.css';

// One sky for the whole page. uDay: 0 afternoon, 1 golden hour, 2 dusk, 3 night.
const SKY = `
uniform float uDay, uLake, uPuff; uniform vec2 uPoint;
vec3 hour(vec3 a, vec3 b, vec3 c, vec3 d) {
  return mix(mix(a, b, clamp(uDay, 0., 1.)), mix(c, d, clamp(uDay - 2., 0., 1.)), clamp(uDay - 1., 0., 1.));
}
float cloud(vec2 p, float wide) {
  float top = .13 + min(.62, wide * .62) * exp(-pow((p.x - wide * .86) / min(.34, wide * .3), 2.));
  float n = fbm(vec3(p * vec2(3.2, 3.8) + vec2(uTime * .014, 0.), uTime * .012));
  return (top * uPuff - p.y) * 1.5 + (n - .5) * 1.55;
}
vec3 sky(vec2 at, vec2 view) {
  vec2 uv = vec2(at.x / view.y, max(at.y / view.y, 0.));
  float wide = view.x / view.y;
  vec3 col = mix(hour(vec3(.03,.22,.60), vec3(.13,.17,.44), vec3(.06,.05,.20), vec3(.01,.02,.075)),
                 hour(vec3(.08,.41,.80), vec3(.50,.27,.50), vec3(.25,.12,.36), vec3(.03,.06,.18)), smoothstep(0., .52, uv.y));
  col = mix(col, hour(vec3(.55,.82,.96), vec3(1.,.62,.36), vec3(.90,.38,.36), vec3(.10,.19,.38)), smoothstep(.45, 1., uv.y));

  // Low sun, only while it is setting.
  float setting = smoothstep(.2, .9, uDay) * (1. - smoothstep(1.5, 2.3, uDay));
  vec2 s = uv - vec2(wide * .3, .5 + uDay * .22);
  col += setting * (vec3(1., .62, .3) * exp(-length(s) * 3.4) * .7 + vec3(1., .9, .7) * (1. - smoothstep(.034, .038, length(s))));

  float dark = smoothstep(1.5, 2.6, uDay);
  if (dark > 0.) {
    for (int i = 0; i < 2; i++) {
      float size = 58. - float(i) * 26.;
      vec2 cell = floor(at / size), f = fract(at / size) - .5;
      float seed = hash(vec3(cell, 3. + float(i)));
      vec2 jitter = vec2(hash(vec3(cell, 7.)), hash(vec3(cell, 11.))) - .5;
      col += dark * step(.62, seed) * (1. - smoothstep(0., 1.5 / size, length(f - jitter * .8))) * vec3(.85, .92, 1.) * (.5 + .4 * sin(uTime * (.5 + seed) + seed * 80.));
    }
    // The comet: a white dust tail, a violet ion tail, and pieces breaking off late at night.
    vec2 head = vec2(wide * .6 - (uDay - 2.) * .07, .2 + (uDay - 2.) * .035);
    vec2 dir = normalize(vec2(.88, -.36));
    vec2 q = uv - head;
    float a = dot(q, dir), b = dot(q, vec2(-dir.y, dir.x));
    float behind = smoothstep(-.004, .01, a);
    float dust = behind * exp(-a * 1.7) * exp(-pow((b - a * a * .1) / (.004 + a * .085), 2.));
    float ion = behind * exp(-a * 1.1) * exp(-pow((b + a * .075) / (.002 + a * .03), 2.));
    vec3 glow = dust * mix(vec3(.75, .95, 1.), vec3(.25, .55, 1.), smoothstep(0., .6, a)) * .9 + ion * vec3(.8, .4, 1.) * .8;
    glow += vec3(.8, .95, 1.) * .0007 / (dot(q, q) + .0005);
    float split = smoothstep(2.6, 3., uDay);
    for (int i = 0; i < 3; i++) {
      float k = float(i) + 1.;
      vec2 r = q - split * vec2(-.035 * k, .03 * k + .012 * k * k);
      float c = dot(r, dir), e = dot(r, vec2(-dir.y, dir.x));
      glow += split * smoothstep(-.002, .004, c) * exp(-c * (9. + k * 3.)) * exp(-pow(e / (.0016 + c * .02), 2.)) * vec3(1., .75, .85) * .8;
    }
    col += glow * dark;
  }

  // Cumulus in flat painted tones: lit crown, body, shaded base.
  vec2 p = vec2(uv.x, 1. - uv.y);
  float d = cloud(p, wide);
  if (d > 0.) {
    float edge = d - cloud(p + vec2(-.035, .06), wide);
    float lit = smoothstep(-.05, .02, edge) * .55 + smoothstep(.06, .12, edge) * .45;
    vec3 body = mix(hour(vec3(.50,.72,.93), vec3(.60,.36,.55), vec3(.24,.12,.34), vec3(.04,.07,.17)),
                    hour(vec3(1.), vec3(1.,.80,.62), vec3(.80,.38,.46), vec3(.11,.17,.32)), lit);
    col = mix(col, body, smoothstep(0., .045, d) * mix(.94, .8, dark));
  }
  return col;
}
void main() {
  vec2 view = uRes / uScale;
  vec2 at = px;
  float wet = step(uLake, at.y), depth = max(at.y - uLake, 0.) / view.y;
  if (wet > 0.) {
    float away = length((at - uPoint) * vec2(1., 2.6));
    float ring = sin(away * .11 - uTime * 5.) * exp(-away * .014) * 7.;
    float wave = noise(vec3(at.x * .009, depth * 60. / (.15 + depth), uTime * .7)) - .5;
    at = vec2(at.x + wave * (14. + depth * 90.) + ring, 2. * uLake - at.y + wave * (6. + depth * 120.) + ring);
  }
  vec3 col = sky(at, view);
  // Far hills and the lights of a town along the shore.
  float up = uLake - at.y;
  if (up < 130.) {
    float hills = 12. + 52. * noise(vec3(at.x * .0052, 4., 0.)) + 10. * noise(vec3(at.x * .03, 9., 0.));
    col = mix(col, vec3(.012, .022, .06), 1. - smoothstep(hills - 1.5, hills, up));
    vec2 cell = floor(vec2(at.x / 13., up / 7.));
    vec2 f = (fract(vec2(at.x / 13., up / 7.)) - .5) * vec2(13., 7.);
    float town = noise(vec3(cell.x * .08, 2., 0.));
    col += step(.72, hash(vec3(cell, 5.))) * step(cell.y, 2.) * step(.42, town) * (1. - smoothstep(.6, 2., length(f))) * vec3(1., .74, .38);
  }
  col = mix(col, col * vec3(.6, .72, .88) + vec3(.004, .01, .03), wet);
  gl_FragColor = vec4(col + (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 255., 1.);
}`;
prepare(SKY);

const HOURS = [['hero', 0], ['skills', .15], ['experience', .6], ['projects', 1.2], ['achievements', 2.1], ['education', 2.6], ['contact', 3]];

// The section in the middle of the screen sets the hour; between two sections it blends.
function sky(set, { height, pointer }) {
    const middle = height / 2;
    let day = 0;
    let before = null;
    for (const [id, hour] of HOURS) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top === undefined) continue;
        if (top > middle) {
            if (before) day = before.hour + (hour - before.hour) * ((middle - before.top) / (top - before.top)) ** 2;
            break;
        }
        before = { top, hour };
        day = hour;
    }
    const lake = document.querySelector('.site-footer')?.getBoundingClientRect().top ?? 1e5;
    set('uDay', day);
    set('uPuff', Math.max(.4, 1 - day * 1.5));
    set('uLake', lake);
    set('uPoint', pointer.x, pointer.y);

    const clock = document.querySelector('.comet-clock');
    if (!clock) return;
    const minutes = Math.round((16 * 60 + 40 + day * 85) / 5) * 5;
    const label = `${Math.floor(minutes / 60) - 12}:${String(minutes % 60).padStart(2, '0')} pm`;
    if (clock.textContent !== label) clock.textContent = label;
}

// Cloud bank the figure stands in: [x, y, radius].
const PUFFS = [[-20, 150, 92], [70, 118, 74], [160, 152, 86], [262, 128, 66], [352, 166, 82], [470, 150, 70], [566, 172, 74], [676, 140, 82], [778, 100, 78], [872, 128, 88], [980, 92, 92], [1092, 124, 82], [1180, 84, 96], [1300, 120, 104], [1420, 90, 96]];

export default function CometHero() {
    return (
        <section id="hero" className="comet-hero section" aria-labelledby="comet-name">
            <ShaderCanvas className="comet-sky" frag={SKY} frame={sky} quality={.7} />
            <div className="comet-figure">
                <img src={portrait} alt="Illustrated portrait of Zeeshan Sarfraz" width="836" height="815" fetchPriority="high" />
            </div>
            <svg className="comet-bank" viewBox="0 -40 1400 560" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
                <g fill="#fff">{PUFFS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}<path d="M0 150H1400V520H0Z" /></g>
                <g fill="#c3e0f8">{PUFFS.map(([x, y, r]) => <circle key={x} cx={x + 16} cy={y + 46} r={r * .9} />)}<path d="M0 210H1400V520H0Z" /></g>
                <g fill="#8fc3ee">{PUFFS.map(([x, y, r]) => <circle key={x} cx={x + 40} cy={y + 104} r={r * .84} />)}<path d="M0 262H1400V520H0Z" /></g>
                <g fill="#b9dcf7">{PUFFS.map(([x, y, r]) => <circle key={x} cx={x - 30} cy={y + 186} r={r * .9} />)}<path d="M0 340H1400V520H0Z" /></g>
                <g fill="#9ccbf1">{PUFFS.map(([x, y, r]) => <circle key={x} cx={x + 24} cy={y + 272} r={r * .84} />)}<path d="M0 430H1400V520H0Z" /></g>
            </svg>
            <div className="container comet-copy">
                <h1 id="comet-name">Zeeshan Sarfraz</h1>
                <p className="comet-role">Full stack developer in Lahore</p>
                <p className="comet-lead">I build useful digital products, from responsive web experiences to mobile apps.</p>
                <div className="comet-cta">
                    <a href="#projects" className="btn btn-primary">See my work <ArrowUpRight size={18} /></a>
                    <a href="/Zeeshan_Sarfraz_Resume.pdf" className="btn btn-outline" target="_blank" rel="noopener noreferrer">View résumé</a>
                </div>
            </div>
            <p className="comet-clock" aria-hidden="true">4:40 pm</p>
        </section>
    );
}
