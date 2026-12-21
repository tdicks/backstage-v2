<?php

namespace App\Support\Sheet;

use App\Models\Jam;
use App\Models\User;
use Illuminate\Broadcasting\Broadcasters\PusherBroadcaster;
use Illuminate\Support\Facades\Broadcast;
use RuntimeException;
use Throwable;

/**
 * Whether live updates work (back office › Connection): how they're set up, whether the app reaches
 * the Reverb server, and who has each jam's sheet open with a connection right now. Anyone not
 * listed is getting the sheet by checking every 10–30 seconds instead.
 */
class LiveHealth
{
    /**
     * @return array{driver: string, is_set_up: bool, browser: array{key: string, host: string, port: int, scheme: string}|null, server: array{is_reached: bool, ms: int|null, error: string|null}, jams: list<array{jam: string, people: list<string>}>}
     */
    public static function check(): array
    {
        $driver = (string) config('broadcasting.default');
        $reverb = (array) config('broadcasting.connections.reverb');
        $isSetUp = $driver === 'reverb'
            && filled($reverb['key'] ?? null)
            && filled($reverb['secret'] ?? null)
            && filled($reverb['app_id'] ?? null)
            && filled($reverb['options']['host'] ?? null);

        $server = ['is_reached' => false, 'ms' => null, 'error' => null];
        $jams = [];

        if ($isSetUp) {
            $started = microtime(true);

            try {
                $broadcaster = Broadcast::connection('reverb');
                $pusher = $broadcaster instanceof PusherBroadcaster ? $broadcaster->getPusher() : null;

                if ($pusher === null) {
                    throw new RuntimeException('Broadcasting isn\'t using Reverb.');
                }

                $channels = (array) ($pusher->get('/channels', ['filter_by_prefix' => 'presence-jam.'], true)['channels'] ?? []);
                $server = ['is_reached' => true, 'ms' => (int) round((microtime(true) - $started) * 1000), 'error' => null];

                $userIds = [];

                foreach (array_keys($channels) as $channel) {
                    $users = (array) ($pusher->get('/channels/'.$channel.'/users', [], true)['users'] ?? []);
                    $userIds[$channel] = array_map(fn (array $user): int => (int) $user['id'], $users);
                }

                $jams = self::peopleOnJams($userIds);
            } catch (Throwable $exception) {
                $server = ['is_reached' => false, 'ms' => null, 'error' => $exception->getMessage()];
            }
        }

        return [
            'driver' => $driver,
            'is_set_up' => $isSetUp,
            'browser' => LiveConfig::forBrowser(),
            'server' => $server,
            'jams' => $jams,
        ];
    }

    /**
     * Names the people connected to each jam's channel, from Reverb's user ids per channel.
     *
     * @param  array<string, list<int>>  $userIdsByChannel  e.g. ['presence-jam.4' => [7, 9]]
     * @return list<array{jam: string, people: list<string>}>
     */
    public static function peopleOnJams(array $userIdsByChannel): array
    {
        $jamIds = [];

        foreach (array_keys($userIdsByChannel) as $channel) {
            if (preg_match('/^presence-jam\.(\d+)$/', $channel, $match) === 1) {
                $jamIds[$channel] = (int) $match[1];
            }
        }

        $jams = Jam::query()->whereIn('id', array_values($jamIds))->pluck('name', 'id');
        $users = User::query()->with('person')->whereIn('id', array_merge(...array_values($userIdsByChannel ?: [[]])))->get()->keyBy('id');

        $found = [];

        foreach ($jamIds as $channel => $jamId) {
            $people = array_map(
                fn (int $userId): string => $users->get($userId)?->person?->name ?? 'Someone',
                $userIdsByChannel[$channel],
            );
            sort($people);
            $found[] = ['jam' => (string) ($jams[$jamId] ?? 'A deleted jam'), 'people' => $people];
        }

        usort($found, fn (array $a, array $b): int => strcmp($a['jam'], $b['jam']));

        return $found;
    }
}
