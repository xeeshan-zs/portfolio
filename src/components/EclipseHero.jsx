import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Hand } from 'lucide-react';
import portrait from '../assets/portrait.webp';
import ShaderCanvas from './ShaderCanvas';
import { prepare } from '../shader';
import '../eclipse.css';

const SKY = `
uniform vec2 uSun, uMoon; uniform float uR, uGain, uReach;
void main() {
  vec2 p = (px - uSun) / uR;
  float d = length(p), aa = 1.2 / uR;
  vec2 dir = p / max(d, 1e-4);
  float x = max(d - 1., 0.) * uR / uReach;
  float off = length(uMoon);
  float totality = 1. - smoothstep(.02, .3, off);

  // Corona: noise that runs along the radius, longest at the poles so the name stays readable.
  float ray = x > 3. || uGain <= 0. ? 0. : fbm(vec3(dir * 2.8, uTime * .035 + x * .16));
  float fine = x > 3. || uGain <= 0. ? 0. : noise(vec3(dir * 26., x * 1.4 - uTime * .14));
  float reach = mix(.16, 1.15, smoothstep(.34, .72, ray)) * mix(1.35, .42, abs(dir.x));
  float corona = exp(-x / (reach * .5 + .05)) * (.4 + .8 * ray + .4 * fine * exp(-x * 2.2));
  vec3 bone = vec3(.97, .97, .9), lime = vec3(.78, .95, .36);
  vec3 col = corona * mix(lime * .75, bone, exp(-x * 4.)) * mix(.25, 1.15, totality);
  col += exp(-x * 22.) * bone * .9 + vec3(.13, .19, .06) * exp(-x * 1.5);

  // The sun is only visible where the moon is not.
  float moon = (1. - smoothstep(1.012 - aa, 1.012 + aa, length(p - uMoon)));
  float sun = (1. - smoothstep(1. - aa, 1. + aa, d)) * (1. - moon);
  col *= 1. - moon;
  col += sun * vec3(1.5, 1.5, 1.35);

  // Diamond ring at the widest gap.
  vec2 bead = -uMoon / max(off, 1e-4);
  vec2 q = (p - bead) * uR / 230.;
  float b = dot(q, q);
  float flare = smoothstep(.012, .05, off) * (1. - smoothstep(.5, 1.6, off) * .8);
  col += flare * vec3(1., 1., .84) * (.006 / (b + .004) + .05 / (sqrt(b) + .12));
  col += flare * bone * .35 * exp(-abs(q.y) * 60.) * exp(-abs(q.x) * 2.4);

  // Stars go out near the glare.
  vec2 cell = floor(px / 46.), at = fract(px / 46.) - .5;
  float seed = hash(vec3(cell, 3.));
  vec2 jitter = vec2(hash(vec3(cell, 7.)), hash(vec3(cell, 11.))) - .5;
  float star = step(.8, seed) * (1. - smoothstep(0., .026, length(at - jitter * .8))) * (.4 + .6 * sin(uTime * (.4 + seed) + seed * 90.));
  vec3 base = vec3(.035, .041, .031) + star * .45 * bone * (1. - moon);

  col = 1. - exp(-col * 1.5);
  base = mix(base, vec3(.012, .014, .01), moon * uGain);
  gl_FragColor = vec4(base + col * uGain + (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 255., 1.);
}`;
prepare(SKY);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Hero: the disc is locked behind the card. Contact: the same sun rises as a horizon.
function sky(set, { time, width, height, pointer, still, canvas }) {
    const stage = document.querySelector('.eclipse-stage')?.getBoundingClientRect();
    const contact = document.getElementById('contact')?.getBoundingClientRect();
    const rise = contact ? clamp((height - contact.top) / (height * .7), 0, 1) : 0;
    let x, y, radius, gain, reach, moonX, moonY;
    if (rise > 0) {
        radius = Math.max(width, 900) * 1.1;
        x = width / 2;
        y = contact.top + radius + 24;
        gain = rise;
        reach = 210;
        const lean = still ? .3 : clamp((pointer.x - x) / width, -.5, .5);
        moonX = -lean * .03;
        moonY = .022;
    } else if (stage) {
        x = stage.left + stage.width / 2;
        y = stage.top + stage.height * .47;
        radius = Math.min(stage.width * .43, 190);
        gain = clamp((stage.bottom + 60) / (height * .75), 0, 1);
        reach = radius;
        const intro = still ? 1 : clamp((time - .1) / 1.5, 0, 1);
        const away = 2.3 * (1 - intro) ** 2.4;
        moonX = -away + (pointer.x < -9e3 ? 0 : clamp((pointer.x - x) / width, -.5, .5) * .075);
        moonY = -away * .38 + (pointer.y < -9e3 ? 0 : clamp((pointer.y - y) / height, -.5, .5) * .075);
    }
    // Between hero and contact the sky is plain, so one frame is enough.
    const plain = !gain;
    if (plain && canvas.dataset.plain) return false;
    canvas.dataset.plain = plain ? 'yes' : '';
    set('uSun', x ?? 0, y ?? 0);
    set('uMoon', moonX ?? 0, moonY ?? 0);
    set('uR', radius ?? 1);
    set('uReach', reach ?? 1);
    set('uGain', gain ?? 0);
}

function IdentitySculpture() {
    const stageRef = useRef(null);
    const [flipped, setFlipped] = useState(false);
    const [dragging, setDragging] = useState(false);
    const rotation = useRef({ x: 0, y: 0 });
    const gesture = useRef({ active: false, moved: false, pointerId: null, startX: 0, startY: 0, rotationX: 0, rotationY: 0 });

    const applyRotation = (x, y) => {
        rotation.current = { x, y };
        const stage = stageRef.current;
        if (!stage) return;
        stage.style.setProperty('--drag-x', `${x}deg`);
        stage.style.setProperty('--drag-y', `${y}deg`);
    };

    const resetView = () => {
        applyRotation(0, 0);
        setFlipped(false);
        stageRef.current?.style.removeProperty('--look-x');
        stageRef.current?.style.removeProperty('--look-y');
    };

    const handlePointerDown = (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        gesture.current = {
            active: true,
            moved: false,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            rotationX: rotation.current.x,
            rotationY: rotation.current.y,
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
        event.currentTarget.style.removeProperty('--look-x');
        event.currentTarget.style.removeProperty('--look-y');
        setDragging(true);
    };

    const handlePointerMove = (event) => {
        const current = gesture.current;
        if (!current.active || current.pointerId !== event.pointerId) return;
        const dx = event.clientX - current.startX;
        const dy = event.clientY - current.startY;
        if (Math.abs(dx) + Math.abs(dy) > 5) current.moved = true;
        const nextX = Math.max(-24, Math.min(24, current.rotationX - dy * .24));
        const nextY = Math.max(-68, Math.min(68, current.rotationY + dx * .3));
        applyRotation(nextX, nextY);
    };

    const handlePointerUp = (event) => {
        if (gesture.current.pointerId !== event.pointerId) return;
        gesture.current.active = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        setDragging(false);
    };

    const handleStageClick = () => {
        if (gesture.current.moved) {
            gesture.current.moved = false;
            return;
        }
        setFlipped((current) => !current);
    };

    const handleStageKeyDown = (event) => {
        const step = event.shiftKey ? 16 : 8;
        if (event.key === 'ArrowLeft') applyRotation(rotation.current.x, Math.max(-68, rotation.current.y - step));
        else if (event.key === 'ArrowRight') applyRotation(rotation.current.x, Math.min(68, rotation.current.y + step));
        else if (event.key === 'ArrowUp') applyRotation(Math.max(-24, rotation.current.x - step), rotation.current.y);
        else if (event.key === 'ArrowDown') applyRotation(Math.min(24, rotation.current.x + step), rotation.current.y);
        else if (event.key === 'Enter' || event.key === ' ') setFlipped((current) => !current);
        else if (event.key === 'Home') resetView();
        else return;
        event.preventDefault();
    };

    useEffect(() => {
        const stage = stageRef.current;
        const motion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
        let frame = 0;
        let bounds;
        let point;

        // One frame per pointer update; no render loop, sensors, or scroll listener.
        const reset = () => {
            cancelAnimationFrame(frame);
            frame = 0;
            bounds = null;
            stage.style.removeProperty('--look-x');
            stage.style.removeProperty('--look-y');
        };
        const move = (event) => {
            if (!motion.matches || event.pointerType === 'touch' || gesture.current.active) return;
            bounds ||= stage.getBoundingClientRect();
            point = { x: event.clientX, y: event.clientY };
            if (frame) return;
            frame = requestAnimationFrame(() => {
                const x = Math.max(-.5, Math.min(.5, (point.x - bounds.left) / bounds.width - .5));
                const y = Math.max(-.5, Math.min(.5, (point.y - bounds.top) / bounds.height - .5));
                stage.style.setProperty('--look-x', `${-y * 14}deg`);
                stage.style.setProperty('--look-y', `${x * 20}deg`);
                frame = 0;
            });
        };
        stage.addEventListener('pointermove', move, { passive: true });
        stage.addEventListener('pointerleave', reset);
        motion.addEventListener('change', reset);
        window.addEventListener('resize', reset, { passive: true });
        return () => {
            reset();
            stage.removeEventListener('pointermove', move);
            stage.removeEventListener('pointerleave', reset);
            motion.removeEventListener('change', reset);
            window.removeEventListener('resize', reset);
        };
    }, []);

    return (
        <div className="eclipse-artwork">
            <div
                ref={stageRef}
                className={`eclipse-stage${flipped ? ' is-flipped' : ''}${dragging ? ' is-dragging' : ''}`}
                role="button"
                tabIndex="0"
                aria-label="Interactive 3D profile. Drag to rotate, tap to flip, or use arrow keys."
                aria-pressed={flipped}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onClick={handleStageClick}
                onKeyDown={handleStageKeyDown}
            >
                <div className="eclipse-scene" aria-hidden="true">
                    <div className="eclipse-orbit eclipse-orbit-inner"><span /><span /></div>
                    <div className="eclipse-identity">
                        <div className="eclipse-card-back"><span>ZS</span><small>Build, ship, improve</small></div>
                        <div className="eclipse-card-edge eclipse-card-edge-right" />
                        <div className="eclipse-card-edge eclipse-card-edge-bottom" />
                        <div className="eclipse-identity-front">
                            <div className="eclipse-id-top"><span>ZS</span><span>Creator series</span></div>
                            <div className="eclipse-id-portrait">
                                <img src={portrait} alt="" width="836" height="815" draggable="false" />
                                <span className="eclipse-id-kanji">創</span>
                            </div>
                            <div className="eclipse-id-bottom">
                                <strong>Zeeshan<br />Sarfraz.</strong>
                                <span>Full stack<br />developer</span>
                            </div>
                            <div className="eclipse-id-barcode"><i /><span>31.52° N, 74.35° E</span></div>
                        </div>
                    </div>
                </div>
            </div>
            <div className="eclipse-artwork-controls">
                <span className="eclipse-interaction-hint"><Hand size={16} /> Drag to rotate, tap to flip</span>
            </div>
        </div>
    );
}

export default function EclipseHero() {
    return (
        <section id="hero" className="eclipse-hero section" aria-labelledby="eclipse-name">
            <ShaderCanvas className="eclipse-sky" frag={SKY} frame={sky} />
            <div className="eclipse-title-row">
                <h1 id="eclipse-name"><span>Zeeshan</span> <span>Sarfraz</span></h1>
                <IdentitySculpture />
            </div>
            <div className="container eclipse-hero-foot">
                <div>
                    <p className="eclipse-hero-statement">A little imagination.<br />A lot of engineering.</p>
                    <p className="eclipse-hero-description">I turn ideas into considered web and mobile experiences. Built with React, Flutter, and a focus on the people using them.</p>
                </div>
                <div className="eclipse-actions">
                    <a className="btn btn-primary" href="#projects">Discover my work <ArrowUpRight size={19} /></a>
                    <a className="eclipse-resume" href="/Zeeshan_Sarfraz_Resume.pdf" target="_blank" rel="noopener noreferrer">View résumé <ArrowUpRight size={16} /></a>
                </div>
                <ul className="eclipse-proof">
                    <li><strong>Full stack developer</strong>Lahore, Pakistan</li>
                    <li><strong>1st place</strong>CosmoCon ’25 Web Hackathon, PUCIT</li>
                    <li><strong>In production</strong>Live websites for real clients</li>
                </ul>
            </div>
        </section>
    );
}
