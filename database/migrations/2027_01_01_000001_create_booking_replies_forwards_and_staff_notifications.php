<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Emails sent to the customer from the booking page
        Schema::create('booking_replies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained('bookings')->cascadeOnDelete();
            $table->string('to_email');
            $table->string('subject');
            $table->text('message');
            $table->json('attachments')->nullable()->comment('[{name, path, size}]');
            $table->string('sent_by_name')->nullable();
            $table->timestamps();
        });

        // Staff a booking was forwarded to (User or AgencyUser)
        Schema::create('booking_forwards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained('bookings')->cascadeOnDelete();
            $table->morphs('staff');
            $table->string('staff_name');
            $table->string('forwarded_by_name')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();
        });

        // The bell at the top of the admin pages
        Schema::create('staff_notifications', function (Blueprint $table) {
            $table->id();
            $table->morphs('recipient');
            $table->string('title');
            $table->text('body')->nullable();
            $table->string('url')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('staff_notifications');
        Schema::dropIfExists('booking_forwards');
        Schema::dropIfExists('booking_replies');
    }
};
