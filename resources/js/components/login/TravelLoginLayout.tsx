import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { Head } from '@inertiajs/react';
import AirportBackdrop from './AirportBackdrop';
import SceneFallback from './SceneFallback';
import './login.css';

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
    const [webgl, setWebgl] = useState(() => typeof window !== 'undefined' && webglAvailable());
    const onFail = useCallback(() => setWebgl(false), []);

    return (
        <>
            <Head title={title}>
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
                <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
            </Head>
            <div className="tl-root">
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
