<?php

namespace App\Enums;

/**
 * Whether someone is coming to a jam. Checking in at the door is recorded separately
 * (`checked_in_at`), so "coming" and "checked in" can both be true.
 */
enum AttendanceStatus: string
{
    case Coming = 'coming';
    case Maybe = 'maybe';
    case NotComing = 'not_coming';
}
