import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Head } from '@inertiajs/react';
import AirportBackdrop from './AirportBackdrop';
import SceneFallback from './SceneFallback';
// Inlined (not a side-effect import) so the styles are inside the server-rendered HTML:
// with `npm run dev` Vite would otherwise only inject them after the JS loads (unstyled flash).
import loginCss from './login.css?inline';

const TravelScene = lazy(() => import('./TravelScene'));

function webglAvailable() {
    try {
        const c = document.createElement('canvas');
        return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
        return false;
    }
}

/**
 * Full-screen login: the 3D travel scene on the left (55%), the sign-in card
 * on the right. On phones the scene becomes a band above the card.
 */
export default function TravelLoginLayout({ title, children }: { title: string; children: ReactNode }) {
    // Decided after mount, so the server render (no WebGL there) and the first client render match
    const [webgl, setWebgl] = useState(false);
    useEffect(() => { setWebgl(webglAvailable()); }, []);
    const onFail = useCallback(() => setWebgl(false), []);

    return (
        <>
            <Head title={title}>
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
                <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
            </Head>
            <style dangerouslySetInnerHTML={{ __html: loginCss }} />
            {/* Inline so the first frame (before the CSS file / the painted backdrop arrive) is already sky and floor */}
            <div className="tl-root" style={{ position: 'fixed', inset: 0, background: 'linear-gradient(180deg, #8fc4ec 0%, #c4e1f6 32%, #eaf5fd 64%, #dfe9f3 64%, #bccddd 100%)' }}>
                <AirportBackdrop />
                <div className="tl-grid">
                    <section className="tl-scene">
                        {webgl ? (
                            <Suspense fallback={<SceneFallback />}>
                                <TravelScene onFail={onFail} />
                            </Suspense>
                        ) : (
                            <SceneFallback />
                        )}
                    </section>
                    <section className="tl-form-side">{children}</section>
                </div>
            </div>
        </>
    );
}
