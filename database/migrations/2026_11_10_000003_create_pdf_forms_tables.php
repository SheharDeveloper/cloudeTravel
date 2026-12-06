<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const PERMISSIONS = ['form.view', 'form.create', 'form.edit', 'form.delete'];

    public function up(): void
    {
        // Forms: PDF forms uploaded on the superadmin side (e.g. a declaration)
        Schema::create('pdf_forms', function (Blueprint $table) {
            $table->id();
            $table->uuid('uid')->unique();
            $table->string('name');
            $table->text('description')->nullable();
            $table->string('file_path');
            $table->string('file_name');
            $table->unsignedBigInteger('file_size')->nullable();
            $table->boolean('status')->default(true);
            $table->nullableMorphs('uploaded_by');
            $table->timestamps();
        });

        // The forms assigned to a visa (Visa → Assign Form)
        Schema::create('visa_pdf_forms', function (Blueprint $table) {
            $table->id();
            $table->foreignId('visa_id')->constrained()->cascadeOnDelete();
            $table->foreignId('pdf_form_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->unique(['visa_id', 'pdf_form_id']);
        });

        // Forms permissions (Roles & Permissions → "form"), on the superadmin side;
        // the superadmin role gets them all
        $now = now();
        foreach (self::PERMISSIONS as $name) {
            DB::table('permissions')->insertOrIgnore(['name' => $name, 'guard_name' => 'web', 'created_at' => $now, 'updated_at' => $now]);
        }
        $superadmin = DB::table('roles')->where('name', 'superadmin')->where('guard_name', 'web')->value('id');
        if ($superadmin) {
            foreach (DB::table('permissions')->where('guard_name', 'web')->whereIn('name', self::PERMISSIONS)->pluck('id') as $permissionId) {
                DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $permissionId, 'role_id' => $superadmin]);
            }
        }
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Schema::dropIfExists('visa_pdf_forms');
        Schema::dropIfExists('pdf_forms');
        DB::table('permissions')->where('guard_name', 'web')->whereIn('name', self::PERMISSIONS)->delete();
        app(\Spatie\Permission\PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
