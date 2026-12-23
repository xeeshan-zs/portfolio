import { useState, useEffect, useLayoutEffect, useRef, lazy, Suspense } from 'react';
import { flushSync } from 'react-dom';
import './index.css';
import Header from './components/Header';
import Navbar from './components/Navbar';
import Skills from './components/Skills';
import ThemeToggle from './components/ThemeToggle';
import Footer from './components/Footer';

const Experience = lazy(() => import('./components/Experience'));
const Projects = lazy(() => import('./components/Projects'));
const Achievements = lazy(() => import('./components/Achievements'));
const Education = lazy(() => import('./components/Education'));
const Contact = lazy(() => import('./components/Contact'));

// Each skin is its hero plus the stylesheet that hero imports. Keep ids in sync with index.html.
const loaders = {
  eclipse: () => import('./components/EclipseHero'),
  editorial: () => import('./components/EditorialHero'),
  ssblue: () => import('./components/SaiyanHero'),
  comet: () => import('./components/CometHero'),
};
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// v4: Anime Editorial became the default. Only an explicit choice is stored.
const STORAGE_KEY = 'portfolio-theme-v4';

const preloadSkins = () => Object.values(loaders).forEach((load) => load().catch(() => {}));

// Sections differ in height between skins, so remember the section being read, not the pixel.
function readingPlace() {
  const section = [...document.querySelectorAll('main > section')].findLast((el) => el.getBoundingClientRect().top <= window.innerHeight / 2);
  const box = section?.getBoundingClientRect();
  const id = section?.id;
  const progress = box ? (window.innerHeight / 2 - box.top) / box.height : 0;
  return {
    restore() {
      const now = id && id !== 'hero' && document.getElementById(id)?.getBoundingClientRect();
      if (now) window.scrollBy({ top: now.top + progress * now.height - window.innerHeight / 2, behavior: 'instant' });
    },
  };
}

// Resolves once the new hero has painted its first frame, or after two seconds if it cannot.
// The old canvas stays in the page until React swaps it, so it must not count.
function heroDrawn(previous) {
  const start = performance.now();
  return new Promise((resolve) => {
    const check = () => {
      const canvas = document.querySelector('#hero canvas');
      const drawn = canvas !== previous && canvas?.style.opacity === '1';
      if (drawn || performance.now() - start > 2000) requestAnimationFrame(resolve);
      else requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
}

function App() {
  // The first hero is lazy; later ones are already loaded and mount without a Suspense pause.
  const [{ theme, Hero }, setSkin] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    const id = Object.hasOwn(loaders, saved ?? '') ? saved : 'editorial';
    return { theme: id, Hero: lazy(loaders[id]) };
  });
  const curtain = useRef(null);
  const switching = useRef(false);

  // Swapping a skin blocks the page for a moment. The curtain grows and fades on the compositor,
  // so it stays smooth while the swap, and the new skin's first drawing, happen behind it.
  const changeTheme = async (next) => {
    if (next === theme || switching.current) return;
    switching.current = true;
    const cover = curtain.current;
    const loaded = loaders[next]().catch(() => null);
    const animate = !reducedMotion.matches;
    try {
      if (animate) {
        cover.dataset.theme = next;
        const reach = Math.hypot(window.innerWidth, window.innerHeight) / 100;
        await cover.animate(
          [{ transform: 'scale(0)', opacity: 1 }, { transform: `scale(${reach})`, opacity: 1 }],
          { duration: 480, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' },
        ).finished;
      }
      // Offline or a failed download: lift the curtain and keep the current skin.
      const module = await loaded;
      if (module) {
        const place = readingPlace();
        const canvas = document.querySelector('#hero canvas');
        localStorage.setItem(STORAGE_KEY, next);
        flushSync(() => setSkin({ theme: next, Hero: module.default }));
        await heroDrawn(canvas);
        place.restore();
      }
      if (animate) {
        await cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'ease-in-out', fill: 'forwards' }).finished;
      }
    } finally {
      cover.getAnimations().forEach((animation) => animation.cancel());
      switching.current = false;
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    // Once the first skin has settled, get the others ready so switching never waits.
    const timer = setTimeout(preloadSkins, 3000);
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg-primary').trim());
  }, [theme]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Scroll animation observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('scroll-visible');
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );

    const observeElements = () => {
      document.querySelectorAll('.scroll-animate:not(.scroll-visible)').forEach((el) => {
        observer.observe(el);
      });
    };

    observeElements();

    const mutationObserver = new MutationObserver(() => {
      observeElements();
    });

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
    };
  }, []);

  return (
    <div className="app">
      <Header />
      <main>
        <Suspense fallback={<section className="hero-loading" aria-label="Loading" />}>
          <Hero />
        </Suspense>
        <Skills theme={theme} />
        <Suspense fallback={null}>
          <Experience />
          <Projects />
          <Achievements />
          <Education />
          <Contact theme={theme} />
        </Suspense>
      </main>
      <Navbar />
      <ThemeToggle theme={theme} setTheme={changeTheme} onOpen={preloadSkins} />
      <div ref={curtain} className="skin-curtain" aria-hidden="true" />
      <Footer />
    </div>
  );
}

export default App;
