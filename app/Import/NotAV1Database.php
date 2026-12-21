<?php

namespace App\Import;

use RuntimeException;

/** An uploaded file that isn't a v1 database (not SQLite, or missing v1's tables). */
class NotAV1Database extends RuntimeException {}
