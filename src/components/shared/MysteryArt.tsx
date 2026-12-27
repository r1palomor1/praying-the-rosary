import { useEffect, useState, type CSSProperties } from 'react';
import { artworkOf, fileOf, type Picture } from '../../data/artwork';
import type { Language } from '../../types';
import './MysteryArt.css';

interface MysteryArtProps {
    picture: Picture;
    language: Language;
    /** The voice prays: the picture comes closer, so slowly that nobody sees it move. */
    isMoving?: boolean;
    /** It can be seen, or it cannot be loaded. */
    onReady?: () => void;
}

/** No screen shows the painting itself wider than this. */
const WIDEST = 640;

/** As long as the new picture appears, and a little more. */
const FADE = 750;

/** A picture that cannot be loaded, or only very slowly, does not hold up the change. */
const PATIENCE = 3000;

/** Numbers without a unit. The styles calculate with them. */
function measures(picture: Picture) {
    const { window: [left, top, right, bottom], face = top } = artworkOf(picture);
    const [x, y, w, h] = [left, top, right - left, bottom - top].map((part) => part / 100);
    return { x, y, w, h, shape: w / h, face: (face / 100 - y) / h };
}

function Painting({ picture, onReady }: { picture: Picture; onReady: () => void }) {
    const { x, y, w, h, shape, face } = measures(picture);
    const [isReady, setIsReady] = useState(false);
    const [isSharp, setIsSharp] = useState(false);
    const ready = () => {
        if (isReady) return;
        setIsReady(true);
        onReady();
    };
    const files = typeof picture === 'string' ? { src: picture } : {
        src: picture.md,
        srcSet: `${picture.sm} 480w, ${picture.md} 800w, ${picture.lg} 1024w`,
        // The file is wider than the part of it that is shown
        sizes: `${Math.round(Math.min(window.innerWidth, WIDEST) / w)}px`,
    };
    return (
        <div
            className={`mystery-art-painting ${isReady ? 'is-ready' : ''} ${isSharp ? 'is-sharp' : ''}`}
            style={{ '--x': x, '--y': y, '--w': w, '--h': h, '--shape': shape, '--face': face } as CSSProperties}
        >
            <div className="mystery-art-fill"><span><img src={typeof picture === 'string' ? picture : picture.sm} alt="" onLoad={ready} onError={ready} /></span></div>
            <div className="mystery-art-frame"><span><img {...files} alt="" onLoad={() => setIsSharp(true)} /></span></div>
        </div>
    );
}

/** The picture of a mystery: the painting itself, without its walls, on a blurred copy of itself. */
export function MysteryArt({ picture, language, isMoving = false, onReady }: MysteryArtProps) {
    const file = fileOf(picture);
    // The one before stays below until the new one covers it
    const [paintings, setPaintings] = useState([picture]);
    if (fileOf(paintings[paintings.length - 1]) !== file) setPaintings([...paintings.filter((one) => fileOf(one) !== file), picture]);
    const [covered, setCovered] = useState('');
    useEffect(() => {
        const timer = setTimeout(() => setPaintings((all) => all.slice(-1)), covered === file ? FADE : PATIENCE);
        return () => clearTimeout(timer);
    }, [file, covered]);

    return (
        <div className={`mystery-art ${isMoving ? 'is-moving' : ''}`} role="img" aria-label={artworkOf(picture).about[language]} style={{ '--shape-now': measures(picture).shape } as CSSProperties}>
            {paintings.map((one) => <Painting key={fileOf(one)} picture={one} onReady={() => {
                setCovered(fileOf(one));
                onReady?.();
            }} />)}
        </div>
    );
}
