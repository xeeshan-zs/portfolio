import { ArrowUpRight } from 'lucide-react';
import portrait from '../assets/portrait.webp';
import EditorialCursor from './EditorialCursor';
import ShaderCanvas from './ShaderCanvas';
import { prepare } from '../shader';
import '../editorial.css';

// Two-plate print: ink dots and hatching from the portrait's tone, with a colour page under the pointer.
const HALFTONE = `
uniform sampler2D uTex; uniform vec2 uImage, uLens, uTilt; uniform float uSize;
vec4 art(vec2 at) {
  // In a wide panel the figure moves right until its cropped shoulder meets the frame.
  float w = uRes.x / uScale;
  float x = max(w * .5, w + 16. - .53 * uSize * uImage.x / uImage.y);
  vec2 q = (at - vec2(x, uRes.y / uScale) - uTilt) / uSize;
  q = vec2(q.x * uImage.y / uImage.x + .47, q.y + 1.);
  return texture2D(uTex, q) * step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.);
}
void main() {
  vec2 size = uRes / uScale;
  vec3 ink = vec3(.078, .098, .106), paper = vec3(1., .992, .973), red = vec3(.784, .196, .165);
  vec3 col = paper;

  // Focus lines, redrawn on twos like hand animation.
  vec2 c = px - size * vec2(.5, .56);
  float a = atan(c.y, c.x), r = length(c) / length(size) * 2.;
  float beat = floor(uTime * 8.);
  float n = noise(vec3(a * 34., beat * 3.7, 1.)) * .65 + noise(vec3(a * 90., beat * 5.1, 4.)) * .35;
  col = mix(col, ink, smoothstep(.56, .6, n) * smoothstep(0., .1, r - .62 - n * .34));

  // Plate one: 45 degree dots sized by tone. The bare face stays paper.
  vec4 tex = art(px);
  mat2 turn = mat2(.7071, .7071, -.7071, .7071);
  float pitch = 6.5;
  vec2 grid = turn * px / pitch;
  vec2 mid = (floor(grid) + .5) * pitch * turn;
  vec4 cell = art(mid);
  float light = dot(cell.rgb, vec3(.3, .55, .15)) / max(cell.a, .01);
  float dots = 1. - smoothstep(-.09, .09, length(fract(grid) - .5) - sqrt(max(0., .8 - light)) * .62);
  float lum = dot(tex.rgb, vec3(.3, .55, .15)) / max(tex.a, .01);
  float solid = 1. - smoothstep(.26, .3, lum);

  // Plate two: the sweater prints in red, slightly off register.
  vec4 off = art(px + vec2(3., -2.));
  float chroma = (off.b - off.r) / max(off.a, .01);
  float cloth = smoothstep(.025, .05, chroma) * step(size.y - uSize * .32, px.y) * off.a;

  vec3 print = mix(paper, ink, light > .74 || light < .5 || lum < .5 ? 0. : dots * .9);
  print = mix(print, red, cloth);
  print = mix(print, ink, solid * (1. - cloth * .999) + cloth * (1. - smoothstep(.1, .13, lum)));

  // Colour page
  float edge = length(px - uLens) + (noise(vec3(px * .035, uTime * .5)) - .5) * 46.;
  float lens = 1. - smoothstep(104., 106., edge);
  vec3 full = tex.rgb / max(tex.a, .01);
  col = mix(col, mix(print, full, lens), tex.a);
  col = mix(col, mix(vec3(.98, .77, .25), col, tex.a), lens * (1. - tex.a));
  col = mix(col, ink, (1. - smoothstep(1.2, 2.4, abs(edge - 106.))) );
  gl_FragColor = vec4(col, 1.);
}`;
prepare(HALFTONE);

function print(set, { width, height, pointer, still, canvas }) {
    const box = canvas.getBoundingClientRect();
    const x = pointer.x - box.left;
    const y = pointer.y - box.top;
    const near = !still && pointer.x > -9e3;
    set('uSize', Math.min(height * .9, width * 1.02));
    set('uLens', still ? -999 : x, still ? -999 : y);
    set('uTilt', near ? Math.max(-14, Math.min(14, (width / 2 - x) * .02)) : 0, 0);
}

export default function EditorialHero() {
    return (
        <section id="hero" className="editorial-hero section" aria-labelledby="editorial-name">
            <EditorialCursor />
            <div className="container">
                <div className="manga-page">
                    <div className="manga-panel manga-title">
                        <div className="manga-in">
                            <h1 id="editorial-name" className="editorial-name"><span>Zeeshan</span> <span>Sarfraz</span></h1>
                            <span className="manga-kana" lang="ja" aria-hidden="true">ジーシャン・サルフラズ</span>
                        </div>
                    </div>
                    <div className="manga-panel manga-face">
                        <div className="manga-in">
                            <img className="manga-fallback" src={portrait} alt="Illustrated portrait of Zeeshan Sarfraz" width="836" height="815" fetchPriority="high" />
                            <ShaderCanvas className="manga-ink" quality={2} frag={HALFTONE} frame={print} image={portrait} />
                            <p className="manga-bubble">I build useful digital products, from responsive web experiences to mobile apps.</p>
                            <span className="manga-sfx" lang="ja" aria-hidden="true">ドドン</span>
                        </div>
                    </div>
                    <div className="manga-panel manga-story">
                        <div className="manga-in">
                            <strong>Full stack developer, Lahore</strong>
                            <p>I work across React, Flutter, and Firebase, with experience delivering live client sites and building products from idea to deployment.</p>
                        </div>
                    </div>
                    <div className="manga-panel manga-act">
                        <div className="manga-in">
                            <a href="#projects" className="btn btn-primary">Explore my work <ArrowUpRight size={18} /></a>
                            <a href="/Zeeshan_Sarfraz_Resume.pdf" className="btn btn-outline" target="_blank" rel="noopener noreferrer">View résumé <ArrowUpRight size={18} /></a>
                        </div>
                    </div>
                    <div className="manga-panel manga-win">
                        <div className="manga-in">
                            <b>1st place</b>
                            <span>CosmoCon ’25 Web Hackathon</span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
