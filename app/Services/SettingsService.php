<?php

namespace App\Services;

use App\Models\Setting;

class SettingsService
{
    public function getIsreviewEnabled()
    {
        return Setting::get('isreview', 'active') === 'active';
    }

    public function setIsreviewEnabled($enabled)
    {
        $value = $enabled ? 'active' : 'inactive';
        return Setting::set('isreview', $value);
    }

    /**
     * The country whose currency Tax Setup price values are entered in.
     * Other countries' amounts are converted from this via exchange_rate.
     */
    public function getDefaultTaxCountryId()
    {
        $value = Setting::get('default_tax_country_id');

        return $value ? (int) $value : null;
    }

    public function setDefaultTaxCountryId($countryId)
    {
        return Setting::set('default_tax_country_id', $countryId);
    }

    /**
     * The heading and the line under it of the home page's offers section
     * ("Prices are down, summer is on"), kept for each agency on its own.
     * Empty = the page shows its standard text.
     */
    public function getOffersText(?int $agencyId): array
    {
        return [
            'title' => $agencyId ? Setting::get("offers_title_agency_{$agencyId}") : null,
            'subtitle' => $agencyId ? Setting::get("offers_subtitle_agency_{$agencyId}") : null,
        ];
    }

    public function setOffersText(int $agencyId, ?string $title, ?string $subtitle): void
    {
        Setting::set("offers_title_agency_{$agencyId}", trim((string) $title));
        Setting::set("offers_subtitle_agency_{$agencyId}", trim((string) $subtitle));
    }

    public function getAll()
    {
        return [
            'isreview' => $this->getIsreviewEnabled(),
        ];
    }

    public function update($data)
    {
        if (isset($data['isreview'])) {
            $this->setIsreviewEnabled($data['isreview']);
        }

        return $this->getAll();
    }
}
