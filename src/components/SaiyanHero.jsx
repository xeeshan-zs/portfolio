import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Zap } from 'lucide-react';
import portrait from '../assets/portrait.webp';
import portraitBlue from '../assets/portrait-blue.webp';
import ShaderCanvas from './ShaderCanvas';
import { prepare } from '../shader';
import '../ssblue.css';

// Shared with the shader; the hold button writes it every frame without re-rendering.
const ki = { power: 0 };

const AURA = `
uniform vec2 uFig; uniform float uSize, uPower, uGain, uStorm, uScroll;
float level(float edge, float v) { return smoothstep(edge, edge + .035, v); }
void main() {
  vec2 view = uRes / uScale;
  vec2 uv = px / view;
  vec3 col = mix(vec3(.008, .024, .07), vec3(.02, .1, .25), uv.y * uv.y);

  // Ki motes rising everywhere, faster as power climbs.
  for (int i = 0; i < 2; i++) {
    float k = float(i), size = 74. - k * 30.;
    vec2 g = vec2(px.x, px.y + uTime * (26. + k * 34. + uPower * 240.) + uScroll * (.25 + k * .2)) / vec2(size, size * 2.6);
    vec2 cell = floor(g);
    float seed = hash(vec3(cell, 2. + k));
    vec2 at = (fract(g) - vec2(.2 + .6 * seed, .5)) * vec2(size, size * 2.6);
    float mote = step(.76, seed) * (1. - smoothstep(.6, 2.2, abs(at.x))) * (1. - smoothstep(0., 16. + uPower * 44., abs(at.y)));
    col += mote * vec3(.25, .75, 1.) * (.35 + uPower * .5);
  }

  // Cel-shaded aura wrapped round the figure: three hard steps, like painted frames.
  vec2 p = vec2(px.x - uFig.x, uFig.y - px.y) / uSize;
  float t = uTime * (1. + uPower * .5);
  p.x += sin(p.y * 4. - t * 3.) * .03 * p.y;
  float w = mix(.55, .31, smoothstep(0., .5, p.y)) * (1. - smoothstep(.72, 1.5 + uPower * .3, p.y));
  float n = fbm(vec3(p.x * 3.4, p.y * 2.1 - t * 1.6, t * .22));
  float heat = 1.12 + uPower * .3 - abs(p.x) / max(w, .02) + (n - .46) * 2.3 * (.4 + max(p.y, 0.));
  heat *= step(-.02, p.y);
  float g = uGain;
  col += g * vec3(.02, .22, .6) * exp(-length(p - vec2(0., .5)) * 2.1) * (1.1 + uPower);
  col = mix(col, vec3(.03, .22, .78), level(.0, heat) * .82 * g);
  col = mix(col, vec3(.05, .62, 1.), level(.24, heat) * .92 * g);
  col = mix(col, vec3(.72, .97, 1.), level(.62 - uPower * .1, heat) * g);

  // Lightning arcs once the power is up.
  float beat = floor(uTime * 13.);
  for (int i = 0; i < 2; i++) {
    float s = float(i) * 2. - 1.;
    float path = s * (.46 + .1 * uPower) + (noise(vec3(p.y * 5., beat, s + 3.)) - .5) * .46 + (noise(vec3(p.y * 21., beat, s)) - .5) * .12;
    float on = step(.52, hash(vec3(beat, s + 2., 5.))) * smoothstep(.12, .4, uPower) * step(s < 0. ? .62 : 0., p.y) * step(p.y, 1.3);
    col += g * on * vec3(.75, .95, 1.) * min(1.6, .0035 / abs(p.x - path));
  }

  // The wish: all seven found, the sky closes over and lights from inside.
  float cloud = fbm(vec3(uv * vec2(3.4, 2.3) + vec2(uTime * .03, 0.), uTime * .05));
  float beam = exp(-abs(uv.x - .5) * 5.) * (1. - uv.y * .8);
  float flash = step(.93, hash(vec3(floor(uTime * 9.), 1., 1.)));
  vec3 storm = vec3(.004, .02, .03) + cloud * vec3(.03, .15, .11) + pow(cloud, 2.) * beam * vec3(1.7, 1.25, .3);
  storm += flash * smoothstep(.45, .75, cloud) * vec3(.45, .7, .65);
  col = mix(col, storm, uStorm);
  gl_FragColor = vec4(col + (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 255., 1.);
}`;
prepare(AURA);

function aura(set, { height, still }) {
    const figure = document.querySelector('.saiyan-figure')?.getBoundingClientRect();
    const contact = document.getElementById('contact')?.getBoundingClientRect();
    const wish = document.documentElement.dataset.wish && contact ? (height - contact.top) / (height * .6) : 0;
    set('uFig', figure ? figure.left + figure.width / 2 : 0, figure ? figure.bottom : 0);
    set('uSize', figure ? figure.height : 1);
    set('uGain', figure && figure.bottom > -200 ? 1 : 0);
    set('uPower', still ? ki.power * .5 : ki.power);
    set('uStorm', Math.min(1, Math.max(0, wish)) * .96);
    set('uScroll', window.scrollY);
}

const SECTIONS = ['hero', 'skills', 'experience', 'projects', 'achievements', 'education', 'contact'];
const STARS = [
    [[20, 20]],
    [[14, 17], [26, 23]],
    [[20, 13], [13, 25], [27, 25]],
    [[14, 14], [26, 14], [14, 26], [26, 26]],
    [[20, 11], [11, 18], [29, 18], [14.5, 28], [25.5, 28]],
    [[14, 12], [26, 12], [10, 21], [30, 21], [15, 30], [25, 30]],
    [[20, 20], [20, 10], [11, 15], [29, 15], [11, 26], [29, 26], [20, 31]],
];
const STAR = 'M0-4.6 1.2-1.5 4.4-1.4 1.9.6 2.7 3.7 0 1.9-2.7 3.7-1.9.6-4.4-1.4-1.2-1.5Z';

// Seven sections, seven Dragon Balls. Reaching a section finds its ball.
function DragonBalls() {
    const [found, setFound] = useState([]);

    useEffect(() => {
        const look = () => {
            const reached = SECTIONS.filter((id) => {
                const top = document.getElementById(id)?.getBoundingClientRect().top;
                return top < window.innerHeight * .55;
            });
            setFound((current) => {
                const next = SECTIONS.filter((id) => current.includes(id) || reached.includes(id));
                return next.length === current.length ? current : next;
            });
        };
        look();
        window.addEventListener('scroll', look, { passive: true });
        return () => window.removeEventListener('scroll', look);
    }, []);

    useEffect(() => {
        if (found.length < SECTIONS.length) return;
        document.documentElement.dataset.wish = 'ready';
        return () => { delete document.documentElement.dataset.wish; };
    }, [found]);

    return (
        <nav className="dragon-balls" aria-label="Dragon Balls, one per section">
            {SECTIONS.map((id, index) => {
                const has = found.includes(id);
                return (
                    <a key={id} href={`#${id}`} className={has ? 'is-found' : ''} aria-label={`${index + 1}-star ball: ${id}${has ? ', found' : ''}`}>
                        <svg viewBox="0 0 40 40" aria-hidden="true">
                            <circle cx="20" cy="20" r="18.5" />
                            {STARS[index].map(([x, y]) => <path key={`${x}-${y}`} d={STAR} transform={`translate(${x} ${y})`} />)}
                        </svg>
                    </a>
                );
            })}
        </nav>
    );
}

// Super Saiyan hair, drawn in the portrait's own coordinates so it lands on the hairline.
const HAIR = 'M206 298Q113 268 66 182Q118 205 172 186Q61 109 34 -24Q106 48 208 50Q128 -60 132 -196Q195 -77 322 -34Q314 -176 372 -306Q401 -175 456 -52Q558 -129 622 -240Q619 -115 560 -4Q669 1 758 -62Q717 40 622 96Q682 134 752 120Q698 196 606 214Q612 240 588 258L562 245Q560 196 536 152Q530 176 512 192Q514 156 494 134Q492 196 446 226Q460 170 436 132Q424 186 384 202Q390 164 372 134Q354 184 318 206Q298 222 288 250Q286 304 272 358Q262 326 250 304Z';
const HAIR_BACK = 'M196 262Q73 208 22 84Q94 128 176 110Q70 14 60 -128Q129 -26 250 0Q210 -135 246 -272Q279 -145 380 -60Q438 -177 506 -288Q517 -174 500 -60Q616 -81 704 -160Q672 -54 590 20Q684 66 784 34Q719 133 604 160L410 60Z';
const HAIR_SHADE = 'M66 182Q118 205 172 186L267 176Q123 196 66 182ZM34 -24Q106 48 208 50L289 94Q117 28 34 -24ZM132 -196Q195 -77 322 -34L357 44Q214 -106 132 -196ZM372 -306Q401 -175 456 -52L438 33Q399 -177 372 -306ZM622 -240Q619 -115 560 -4L500 62Q580 -127 622 -240ZM758 -62Q717 40 622 96L537 122Q683 6 758 -62ZM752 120Q698 196 606 214L528 192Q681 154 752 120ZM572 250Q566 190 536 152Q530 176 512 192Q514 156 494 134Q492 196 446 226Q460 170 436 132Q424 186 384 202Q390 164 372 134Q354 184 318 206Q298 222 288 250L262 268Q284 214 282 160Q318 150 336 92Q360 116 380 66Q410 108 424 74Q458 104 482 60Q500 104 530 82Q560 134 596 118Q590 180 604 222Z';
const HAIR_LINES = 'M208 263Q163 252 130 219M204 151Q144 116 110 55M267 43Q212 -13 192 -89M375 -9Q364 -91 372 -173M482 -8Q530 -67 559 -137M564 47Q624 29 671 -14M599 145Q644 150 684 130';
const Eye = ({ x, y }) => (
    <g transform={`translate(${x} ${y})`}>
        <ellipse rx="12.5" ry="20" fill="#0b1b33" /><ellipse rx="10" ry="16.5" fill="#19b4ff" />
        <ellipse cy="3" rx="4.5" ry="8" fill="#0b1b33" /><ellipse cx="3" cy="-9" rx="4" ry="6" fill="#fff" />
    </g>
);
const SaiyanHair = () => (
    <svg className="saiyan-hair" viewBox="0 0 836 815" aria-hidden="true">
        <defs>
            <linearGradient id="ki-hair" x1="0" y1="-300" x2="0" y2="300" gradientUnits="userSpaceOnUse">
                <stop stopColor="#c6f6ff" /><stop offset=".45" stopColor="#4cc6fb" /><stop offset="1" stopColor="#1f9cec" />
            </linearGradient>
            <clipPath id="ki-hair-clip"><path d={HAIR} /></clipPath>
        </defs>
        <Eye x={368} y={281} /><Eye x={513} y={285} />
        <g className="saiyan-spikes" stroke="#0b1b33" strokeWidth="8" strokeLinejoin="round">
            <path className="saiyan-spikes-back" d={HAIR_BACK} fill="#1457b8" />
            <path d={HAIR} fill="url(#ki-hair)" />
            <g clipPath="url(#ki-hair-clip)" stroke="none"><path d={HAIR_SHADE} fill="#1a78d6" /></g>
            <path d={HAIR_LINES} fill="none" stroke="#0f56ad" strokeWidth="5" strokeLinecap="round" />
            <path d={HAIR} fill="none" />
        </g>
    </svg>
);

export default function SaiyanHero() {
    const heroRef = useRef(null);
    const readout = useRef(null);
    const frame = useRef(0);
    const holding = useRef(false);
    const charged = useRef(false); // the click that ends a completed charge is not a second press
    const [ascended, setAscended] = useState(false);

    const show = (power) => {
        ki.power = power;
        heroRef.current?.style.setProperty('--power', power.toFixed(3));
        heroRef.current?.classList.toggle('is-charging', power > 0 && power < 1);
        // The hair flares up three times on the way, before it holds.
        heroRef.current?.classList.toggle('is-flaring', power < 1 && [.5, .7, .86].some((at) => power > at && power < at + .07));
        if (readout.current) readout.current.textContent = Math.round(1000 + power ** 2 * 8001).toLocaleString('en');
    };

    const ascend = (on) => {
        cancelAnimationFrame(frame.current);
        holding.current = false;
        show(on ? 1 : 0);
        setAscended(on);
    };

    const charge = () => {
        cancelAnimationFrame(frame.current);
        let last = performance.now();
        const step = (now) => {
            const delta = (now - last) / 1000;
            last = now;
            const power = Math.min(1, Math.max(0, ki.power + delta * (holding.current ? .48 : -.9)));
            show(power);
            if (power === 1) { charged.current = true; ascend(true); }
            else if (holding.current || power > 0) frame.current = requestAnimationFrame(step);
        };
        frame.current = requestAnimationFrame(step);
    };

    useEffect(() => () => {
        cancelAnimationFrame(frame.current);
        ki.power = 0;
    }, []);

    return (
        <section id="hero" ref={heroRef} className={`saiyan-hero section${ascended ? ' is-ascended' : ''}`} aria-labelledby="saiyan-name">
            <ShaderCanvas className="saiyan-sky" frag={AURA} frame={aura} />
            <DragonBalls />
            <h1 id="saiyan-name" className="saiyan-name"><span>Zeeshan</span> <span>Sarfraz</span></h1>
            <div className="saiyan-figure">
                {[1, 2, 3, 4, 5, 6].map((rock) => <i key={rock} className="saiyan-rock" />)}
                <img src={portrait} alt="Illustrated portrait of Zeeshan Sarfraz" width="836" height="815" fetchPriority="high" />
                <img className="saiyan-blue" src={portraitBlue} alt="" width="836" height="815" />
                <SaiyanHair />
            </div>
            <div className="saiyan-flash" aria-hidden="true" />
            <div className="container saiyan-copy">
                <p className="saiyan-role">Full Stack Developer</p>
                <p className="saiyan-lead">
                    Passionate about building exceptional digital experiences. Specializing in
                    competitive programming, web development, and software engineering. Turning complex
                    ideas into elegant, scalable solutions.
                </p>
                <div className="saiyan-cta">
                    <a href="#projects" className="btn btn-primary">View Projects <ArrowRight size={18} /></a>
                    <a href="#contact" className="btn btn-outline">Get in Touch</a>
                </div>
            </div>
            <div className="saiyan-meter">
                <p><span ref={readout}>1,000</span><small>{ascended ? 'Power level. It’s over 9,000!' : 'Power level'}</small></p>
                <div className="saiyan-bar" aria-hidden="true"><i /></div>
                {/* A press charges; keyboard and assistive clicks (detail 0) switch directly. */}
                <button
                    type="button"
                    className="saiyan-charge"
                    aria-pressed={ascended}
                    onPointerDown={(event) => {
                        charged.current = false;
                        if (ascended || event.button) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        holding.current = true;
                        charge();
                    }}
                    onPointerUp={() => { holding.current = false; }}
                    onPointerCancel={() => { holding.current = false; }}
                    onContextMenu={(event) => event.preventDefault()}
                    onClick={(event) => {
                        if (event.detail === 0) ascend(!ascended);
                        else if (ascended && !charged.current) ascend(false);
                        charged.current = false;
                    }}
                >
                    <Zap size={20} /> {ascended ? 'Power down' : 'Hold to power up'}
                </button>
            </div>
        </section>
    );
}
