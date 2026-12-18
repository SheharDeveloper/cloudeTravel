import { usePage } from '@inertiajs/react';
import TravelLoginLayout from '@/components/login/TravelLoginLayout';
import LoginCard from '@/components/login/LoginCard';

/** Agency staff login and Client login on an agency's domain (same page, `isClient` switches) */
export default function AgencyLogin() {
    const { agencyName, logo, status, isClient, errors } = usePage().props as unknown as {
        agencyName: string;
        logo?: string | null;
        status?: string | null;
        isClient?: boolean;
        errors?: Record<string, string>;
    };

    return (
        <TravelLoginLayout title={`${isClient ? 'Client Login' : 'Login'} · ${agencyName}`}>
            <LoginCard
                action={isClient ? '/agency/client-login' : '/agency/login'}
                brandName={agencyName}
                brandLogo={logo}
                subtitle={isClient ? 'Sign in to your client account' : 'Sign in to your travel partner account'}
                status={status}
                errors={errors}
                links={[isClient
                    ? { prefix: 'Agency staff?', href: '/agency/login', label: 'Staff login' }
                    : { prefix: 'Are you a client?', href: '/agency/client-login', label: 'Client login' }]}
            />
        </TravelLoginLayout>
    );
}
