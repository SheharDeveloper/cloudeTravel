<?php

use App\Http\Controllers\Admin\HeroImageController;
use Illuminate\Support\Facades\Route;

// Hero Images (Inertia): the home page slider's images
Route::get('hero-image', [HeroImageController::class, 'index'])->name('admin.hero-image.index');
Route::post('hero-image', [HeroImageController::class, 'store'])->name('admin.hero-image.store');
// POST (multipart, for the image) to edit
Route::post('hero-image/{id}', [HeroImageController::class, 'update'])->whereNumber('id')->name('admin.hero-image.update');
Route::put('hero-image/{id}/status', [HeroImageController::class, 'toggleStatus'])->whereNumber('id')->name('admin.hero-image.status');
Route::delete('hero-image/{id}', [HeroImageController::class, 'destroy'])->whereNumber('id')->name('admin.hero-image.destroy');
