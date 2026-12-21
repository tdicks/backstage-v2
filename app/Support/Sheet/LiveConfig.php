<?php

namespace App\Support\Sheet;

/**
 * What the app needs to hear about sheet changes: Reverb's public key and where to connect. Read
 * at runtime from the page shell, so a deploy needs no front-end build variables. Null when
 * broadcasting isn't set up, and the app falls back to fetching the sheet every so often.
 */
class LiveConfig
{
    /**
     * @return array{key: string, host: string, port: int, scheme: string}|null
     */
    public static function forBrowser(): ?array
    {
        $key = config('broadcasting.connections.reverb.key');
        $browser = config('broadcasting.connections.reverb.browser');

        if (config('broadcasting.default') !== 'reverb' || ! is_string($key) || $key === '' || empty($browser['host'])) {
            return null;
        }

        return [
            'key' => $key,
            'host' => (string) $browser['host'],
            'port' => (int) $browser['port'],
            'scheme' => (string) $browser['scheme'],
        ];
    }
}
