import { usePage } from '@inertiajs/react';
import TravelLoginLayout from '@/components/login/TravelLoginLayout';
import LoginCard from '@/components/login/LoginCard';

/** Superadmin login (Fortify: POST /login) */
export default function Login() {
    const { errors, status, canResetPassword, canRegister } = usePage().props as {
        errors?: Record<string, string>;
        status?: string | null;
        canResetPassword?: boolean;
        canRegister?: boolean;
    };

    return (
        <TravelLoginLayout title="Login">
            <LoginCard
                action="/login"
                brandName="CloudTravel"
                brandLogo="/images/logo.png"
                subtitle="Sign in to your travel partner account"
                status={status}
                errors={errors}
                forgotHref={canResetPassword ? '/forgot-password' : null}
                links={canRegister ? [{ prefix: "Don't have an account?", href: '/register', label: 'Create one' }] : []}
            />
        </TravelLoginLayout>
    );
}
