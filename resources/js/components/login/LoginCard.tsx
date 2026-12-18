import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { ArrowRight, CircleAlert, CircleCheck, Eye, EyeOff, LoaderCircle, Lock, Mail, Plane, ShieldCheck } from 'lucide-react';

/**
 * The glass sign-in card used by every login (superadmin, agency, client).
 * It only collects email / password / remember and POSTs them to `action` —
 * the authentication itself stays in the existing controllers.
 */
export interface LoginCardProps {
    action: string;
    brandName: string;
    brandLogo?: string | null;
    subtitle: string;
    status?: string | null;
    errors?: Record<string, string>;
    forgotHref?: string | null;
    links?: { href: string; label: string; prefix?: string }[];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginCard({ action, brandName, brandLogo, subtitle, status, errors = {}, forgotHref, links = [] }: LoginCardProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [remember, setRemember] = useState(false);
    const [show, setShow] = useState(false);
    const [loading, setLoading] = useState(false);
    const [local, setLocal] = useState<Record<string, string>>({});
    const [logoFailed, setLogoFailed] = useState(false);

    // a fresh server error replaces the local checks
    useEffect(() => { if (Object.keys(errors).length) setLocal({}); }, [errors]);

    const fieldError = (k: 'email' | 'password') => local[k] ?? errors[k];
    // a failed sign-in comes back on "email"; show it as the card's message
    const banner = !local.email && errors.email && /credential|match|incorrect|throttle|too many|inactive|disabled|not allowed/i.test(errors.email) ? errors.email : null;

    const submit = (e: { preventDefault: () => void }) => {
        e.preventDefault();
        const next: Record<string, string> = {};
        if (!email.trim()) next.email = 'Enter your email address.';
        else if (!EMAIL.test(email.trim())) next.email = 'Enter a valid email address.';
        if (!password) next.password = 'Enter your password.';
        setLocal(next);
        if (Object.keys(next).length) return;

        setLoading(true);
        router.post(action, { email: email.trim(), password, remember }, {
            preserveScroll: true,
            onFinish: () => setLoading(false),
        });
    };

    return (
        <div className="tl-card">
            <div className="tl-brand">
                {brandLogo && !logoFailed ? (
                    <span className="tl-logo-chip"><img src={brandLogo} alt={brandName} onError={() => setLogoFailed(true)} /></span>
                ) : (
                    <span className="tl-logo-mark"><Plane size={22} /></span>
                )}
                {(!brandLogo || logoFailed) && <span className="tl-brand-name">{brandName}</span>}
            </div>

            <h1 className="tl-title">Welcome Back</h1>
            <p className="tl-subtitle">{subtitle}</p>

            {status && <div className="tl-alert tl-alert-ok"><CircleCheck size={18} /><span>{status}</span></div>}
            {banner && <div className="tl-alert tl-alert-err" role="alert"><CircleAlert size={18} /><span>{banner}</span></div>}

            <form onSubmit={submit} noValidate>
                <label className="tl-label" htmlFor="tl-email">Email address</label>
                <div className={`tl-field ${fieldError('email') && !banner ? 'is-invalid' : ''}`}>
                    <Mail size={18} className="tl-field-icon" />
                    <input
                        id="tl-email"
                        type="email"
                        autoComplete="username"
                        placeholder="you@company.com"
                        value={email}
                        autoFocus
                        onChange={(e) => { setEmail(e.target.value); if (local.email) setLocal({ ...local, email: '' }); }}
                        aria-invalid={Boolean(fieldError('email'))}
                    />
                </div>
                {fieldError('email') && !banner && <div className="tl-error">{fieldError('email')}</div>}

                <label className="tl-label" htmlFor="tl-password">Password</label>
                <div className={`tl-field ${fieldError('password') ? 'is-invalid' : ''}`}>
                    <Lock size={18} className="tl-field-icon" />
                    <input
                        id="tl-password"
                        type={show ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); if (local.password) setLocal({ ...local, password: '' }); }}
                        aria-invalid={Boolean(fieldError('password'))}
                    />
                    <button type="button" className="tl-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                        {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>
                {fieldError('password') && <div className="tl-error">{fieldError('password')}</div>}

                <div className="tl-row">
                    <label className="tl-check">
                        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                        <span className="tl-check-box" />
                        Remember me
                    </label>
                    {forgotHref && <a className="tl-link" href={forgotHref}>Forgot password?</a>}
                </div>

                <button type="submit" className="tl-submit" disabled={loading}>
                    {loading ? <><LoaderCircle size={20} className="tl-spin" /> Signing in…</> : <>Sign In <ArrowRight size={19} /></>}
                </button>
            </form>

            <div className="tl-secure"><ShieldCheck size={17} /> Secure Login <span>· 256-bit SSL encrypted</span></div>

            {links.length > 0 && (
                <div className="tl-links">
                    {links.map((l) => (
                        <span key={l.href}>{l.prefix && <>{l.prefix} </>}<a className="tl-link" href={l.href}>{l.label}</a></span>
                    ))}
                </div>
            )}
        </div>
    );
}
