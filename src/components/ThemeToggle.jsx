import { useEffect, useState } from 'react';
import { Palette, X } from 'lucide-react';
import './ThemeToggle.css';

const themes = [
    { id: 'editorial', label: 'Anime Editorial', color: '#e0564c', desc: 'An inked manga page' },
    { id: 'eclipse', label: 'Eclipse', color: '#d5f478', desc: 'A live total eclipse' },
    { id: 'ssblue', label: 'SS Blue Goku', color: '#00ccff', desc: 'Hold to power up' },
    { id: 'comet', label: 'Comet', color: '#ffb673', desc: 'An anime sky, day to night' },
];

const ThemeToggle = ({ theme, setTheme, onOpen }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [hinting, setHinting] = useState(true);
    const currentTheme = themes.find((item) => item.id === theme) || themes[0];

    useEffect(() => {
        if (!isOpen) return;
        const close = (event) => { if (event.key === 'Escape') setIsOpen(false); };
        window.addEventListener('keydown', close);
        return () => window.removeEventListener('keydown', close);
    }, [isOpen]);

    return (
        <>
            {isOpen && <div className="theme-overlay" onClick={() => setIsOpen(false)} />}
            <div className="theme-toggle-wrapper">
                {isOpen && (
                    <div className="theme-panel">
                        <div className="theme-panel-header">
                            <h2 className="theme-panel-title">Choose a skin</h2>
                            <button className="theme-panel-close" onClick={() => setIsOpen(false)} aria-label="Close theme menu">
                                <X size={16} />
                            </button>
                        </div>
                        <div className="theme-grid">
                            {themes.map((t) => (
                                <button
                                    key={t.id}
                                    className={`theme-card theme-card--${t.id} ${theme === t.id ? 'active' : ''}`}
                                    onClick={() => { setTheme(t.id); setIsOpen(false); }}
                                    aria-label={`${t.label}: ${t.desc}`}
                                    aria-pressed={theme === t.id}
                                    style={{ '--theme-swatch': t.color }}
                                >
                                    <span className="theme-card-art" aria-hidden="true" />
                                    <span className="theme-card-name">{t.label}</span>
                                    <span className="theme-card-desc">{t.desc}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                {hinting && <span className="theme-hint" aria-hidden="true">Switch theme here</span>}
                <button
                    className={`theme-toggle${isOpen ? ' is-open' : ''}`}
                    onClick={() => {
                        setHinting(false);
                        if (!isOpen) onOpen();
                        setIsOpen(!isOpen);
                    }}
                    aria-label={`Change theme. Current theme: ${currentTheme.label}`}
                    aria-expanded={isOpen}
                    title={`Theme: ${currentTheme.label}`}
                    style={{ '--theme-swatch': currentTheme.color }}
                >
                    <span className="theme-toggle-mark" aria-hidden="true"><Palette size={16} /></span>
                </button>
            </div>
        </>
    );
};

export default ThemeToggle;
