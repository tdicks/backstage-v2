<?php

namespace App\Support;

use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * A member's invite: one code for the whole night, so a group of newcomers can all scan the same
 * QR. It names the inviter and lasts until 4am the next morning where the jams are. Nothing is
 * stored; the code is signed with the app key.
 */
class Invites
{
    /** The hour (local) an evening's invites stop working. */
    private const int ENDS_AT_HOUR = 4;

    /** An invite made in the small hours still lasts at least this long. */
    private const int MINIMUM_HOURS = 2;

    /**
     * @return array{token: string, expires_at: CarbonImmutable}
     */
    public function for(User $inviter, ?CarbonInterface $now = null): array
    {
        $expiresAt = $this->endOfNight($now ?? CarbonImmutable::now());
        $payload = $inviter->id.'.'.$expiresAt->getTimestamp();

        return ['token' => $this->encode($payload).'.'.$this->sign($payload), 'expires_at' => $expiresAt];
    }

    /** The member a code still lets people join with, or null if it's run out or was never real. */
    public function inviter(string $token): ?User
    {
        [$encoded, $signature] = array_pad(explode('.', $token, 2), 2, '');
        $payload = $this->decode($encoded);

        if ($payload === null || ! hash_equals($this->sign($payload), $signature)) {
            return null;
        }

        [$id, $expires] = array_pad(explode('.', $payload, 2), 2, '0');

        if ((int) $expires <= now()->getTimestamp()) {
            return null;
        }

        $inviter = User::query()->find((int) $id);

        return $inviter?->canInvite() ? $inviter : null;
    }

    private function endOfNight(CarbonInterface $now): CarbonImmutable
    {
        $local = CarbonImmutable::instance($now)->setTimezone((string) config('app.jam_timezone'));
        $end = $local->setTime(self::ENDS_AT_HOUR, 0);

        while ($end->lessThan($local->addHours(self::MINIMUM_HOURS))) {
            $end = $end->addDay();
        }

        return $end->utc();
    }

    private function sign(string $payload): string
    {
        return substr(hash_hmac('sha256', 'invite:'.$payload, (string) config('app.key')), 0, 32);
    }

    private function encode(string $payload): string
    {
        return rtrim(strtr(base64_encode($payload), '+/', '-_'), '=');
    }

    private function decode(string $encoded): ?string
    {
        $decoded = base64_decode(strtr($encoded, '-_', '+/'), true);

        return $decoded === false || ! preg_match('/^\d+\.\d+$/', $decoded) ? null : $decoded;
    }
}
