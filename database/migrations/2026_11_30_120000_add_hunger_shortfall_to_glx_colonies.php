<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Hunger by share (spec 2026-11-30-druckkonzept-ereignisse-hunger): the food step of the tick
 * stores how many colonists went unfed and how many needed food, so the trust penalty and its
 * displays read the same numbers between Sol changes. Both 0 while the colony is fed.
 *
 * v_glx_colonies freezes the column list of `SELECT *` at creation time, so the view is
 * dropped before and recreated after the column change (see docs/deployment-db.md).
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS v_glx_colonies');

        Schema::table('glx_colonies', function (Blueprint $table) {
            $table->unsignedInteger('hunger_unfed')->default(0);
            $table->unsignedInteger('hunger_need')->default(0);
        });

        $this->createView();
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS v_glx_colonies');

        Schema::table('glx_colonies', function (Blueprint $table) {
            $table->dropColumn(['hunger_unfed', 'hunger_need']);
        });

        $this->createView();
    }

    private function createView(): void
    {
        DB::statement('CREATE SQL SECURITY INVOKER VIEW v_glx_colonies AS SELECT * FROM glx_colonies');
    }
};
