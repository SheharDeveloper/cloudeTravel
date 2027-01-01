// Countries from our own database (Country Management), the same list as the flight search
const COUNTRIES_API = '/api/locations/countries';

export interface CountryData {
    code: string;
    name: string;
    flag_url?: string;
}

interface CountryResponse {
    countryCode: string;
    countryName: string;
    flag_url?: string;
}

export const countryService = {
    // Fetch all countries (sorted by name)
    async getAllCountries(): Promise<CountryData[]> {
        try {
            const response = await fetch(COUNTRIES_API, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('Failed to fetch countries');

            const data: CountryResponse[] = await response.json();
            return data.map((country) => ({
                code: country.countryCode,
                name: country.countryName,
                flag_url: country.flag_url,
            }));
        } catch (error) {
            console.error('Error fetching countries:', error);
            return getDefaultCountries();
        }
    },
};

// Default countries fallback
function getDefaultCountries(): CountryData[] {
    return [
        { code: 'GB', name: 'United Kingdom' },
        { code: 'IN', name: 'India' },
        { code: 'US', name: 'United States' },
        { code: 'FR', name: 'France' },
        { code: 'AE', name: 'United Arab Emirates' },
        { code: 'SG', name: 'Singapore' },
        { code: 'CA', name: 'Canada' },
        { code: 'AU', name: 'Australia' },
        { code: 'DE', name: 'Germany' },
        { code: 'JP', name: 'Japan' },
    ];
}
