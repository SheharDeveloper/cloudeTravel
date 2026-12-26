<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** The superadmin's list of documents requested for one application. */
class UpdateApplicationDocumentsRequest extends FormRequest
{
    public function authorize(): bool
    {
        // The superadmin, or its staff with "visa.edit"
        return \App\Services\VisaApplicationService::isAdminSide('edit');
    }

    public function rules(): array
    {
        return [
            'documents' => 'present|array',
            'documents.*.id' => 'nullable|integer',
            'documents.*.name' => 'required|string|max:255|distinct:ignore_case',
            'documents.*.description' => 'nullable|string|max:1000',
            'documents.*.is_required' => 'nullable|boolean',
        ];
    }

    public function messages(): array
    {
        return [
            'documents.*.name.required' => 'Every document needs a name.',
            'documents.*.name.distinct' => 'Each document name can only be requested once.',
        ];
    }
}
