<?php

namespace App\Enums;

/**
 * Everything Backstage tells someone about, in sheet words. Each type belongs to one of five plain
 * groups, which are what people turn phone and email on or off for (see domain/notifications.md).
 * The words are written from the stored data when shown, so grouped notices can grow.
 */
enum NoticeType: string
{
    case SwapLetHave = 'swap.let-have';
    case SwapKept = 'swap.kept';
    case SwapOnYourSet = 'swap.on-your-set';
    case AskAccepted = 'ask.accepted';
    case AskDeclined = 'ask.declined';
    case PutOn = 'part.put-on';
    case Moved = 'part.moved';
    case TakenOff = 'part.taken-off';
    case SongRubbedOut = 'song.rubbed-out';
    case SetRubbedOut = 'set.rubbed-out';
    case SetsAdded = 'set.added';
    case SetMovedJam = 'set.moved-jam';
    case SetMovedHere = 'set.moved-here';
    case SignedUp = 'set.signed-up';
    case SetChanged = 'set.changed';
    case LookingForPerformers = 'set.looking';
    case SetHandedOver = 'set.handed-over';
    case HelperAdded = 'helper.added';
    case HelperRemoved = 'helper.removed';
    case JamAnnounced = 'jam.announced';
    case JamMoved = 'jam.moved';
    case JamCancelled = 'jam.cancelled';
    case JoinedWithInvite = 'member.joined';
    case MemberLeft = 'member.left';
    case InterestTaken = 'interest.taken';
    case GuestMatched = 'member.guest-matched';
    /** No longer sent: standard suggestions were removed (2026-12-29). Kept so earlier notices still show. */
    case StandardAccepted = 'song.standard';

    /**
     * Your parts (anything that changes what you play), sets you run, or jams. Asks for you are
     * worked out live; the one notice in that group is someone taking a part you were interested in.
     */
    public function group(): NoticeGroup
    {
        return match ($this) {
            self::SwapLetHave, self::SwapKept, self::PutOn, self::Moved, self::TakenOff, self::SongRubbedOut, self::SetRubbedOut, self::SetMovedJam,
            self::HelperAdded, self::HelperRemoved, self::GuestMatched => NoticeGroup::Parts,
            self::InterestTaken => NoticeGroup::Asks,
            self::AskAccepted, self::AskDeclined, self::SwapOnYourSet, self::SignedUp, self::SetChanged, self::SetHandedOver, self::MemberLeft,
            self::LookingForPerformers => NoticeGroup::Sets,
            self::JamAnnounced, self::SetsAdded, self::SetMovedHere, self::JamMoved, self::JamCancelled, self::JoinedWithInvite, self::StandardAccepted => NoticeGroup::Jams,
        };
    }

    /**
     * The notice in words, e.g. "Sam let you have bass on Valerie".
     *
     * @param  array<string, mixed>  $data
     */
    public function text(array $data): string
    {
        $actor = (string) ($data['actor'] ?? 'Someone');
        $part = mb_strtolower((string) ($data['part'] ?? 'a part'));
        $song = (string) ($data['song'] ?? 'a song');
        $set = (string) ($data['set'] ?? 'a set');
        $jam = (string) ($data['jam'] ?? 'The jam');

        return match ($this) {
            self::SwapLetHave => "{$actor} let you have {$part} on {$song}",
            self::SwapKept => "{$actor} kept {$part} on {$song}",
            self::SwapOnYourSet => ucfirst($part)." on {$song} changed from {$data['from']} to {$data['to']}",
            self::AskAccepted => "{$actor}'s in for {$part} on {$song}",
            self::AskDeclined => "{$actor} can't play {$part} on {$song} this time",
            self::PutOn => "{$actor} put you on {$part} on {$song}",
            self::Moved => "{$actor} moved you from {$data['from']} to {$part} on {$song}",
            self::TakenOff => "{$actor} removed you from {$part} on {$song}",
            self::SongRubbedOut => "{$actor} deleted {$song} from {$set}, where you were on {$data['what']}",
            self::SetRubbedOut => "{$actor} deleted {$set}, where you were on {$data['what']}",
            self::SetMovedJam => "{$actor} moved {$set} from {$data['from']} to {$jam}, where you’re on {$data['what']}",
            self::SetMovedHere => "{$actor} moved {$set} from {$data['from']} to your jam {$jam}",
            self::SignedUp => $this->signUps($data),
            self::SetChanged => "{$actor} ({$data['as']}) changed {$set}: ".self::listed(array_values($data['changes'] ?? [])),
            self::SetsAdded => $this->newSets($data, $jam),
            self::LookingForPerformers => "{$data['owner']}'s set {$set} is looking for ".self::eitherOf($data['parts'] ?? []).': '.self::listed($data['songs'] ?? []),
            self::SetHandedOver => "{$actor} handed {$set} to you",
            self::HelperAdded => "{$actor} added you as a collaborator on {$set}",
            self::HelperRemoved => "{$actor} removed you as a collaborator on {$set}",
            self::JamAnnounced => "{$jam} is on the sheet, sign-ups open",
            self::JamMoved => "{$jam} moved to {$data['date']}",
            self::JamCancelled => "{$jam} was cancelled",
            self::JoinedWithInvite => "{$actor} joined with your invite",
            self::StandardAccepted => "{$song} is now a standard",
            self::GuestMatched => ((int) ($data['count'] ?? 1)) === 1
                ? "{$actor} put a part written in as “{$data['name']}” under your name"
                : "{$actor} put {$data['count']} parts written in as “{$data['name']}” under your name",
            self::InterestTaken => "{$actor} took {$part} on {$song}",
            self::MemberLeft => ((int) ($data['count'] ?? 1)) > 1
                ? "{$data['name']} left Backstage, so {$data['count']} parts on {$set} are free"
                : "{$data['name']} left Backstage, so {$part} on {$song} is free",
        };
    }

    /**
     * The words in a notice's text that carry it, to show in bold: who, the part, the song, the set,
     * the jam (agreed 2026-12-23, "Priya signed up for keys on Jolene").
     *
     * @param  array<string, mixed>  $data
     * @return list<string>
     */
    public function boldWords(array $data): array
    {
        $words = [];

        foreach (['actor', 'owner', 'song', 'set', 'jam', 'from', 'to', 'name'] as $key) {
            if (isset($data[$key]) && is_string($data[$key])) {
                $words[] = $data[$key];
            }
        }

        if (isset($data['part']) && is_string($data['part'])) {
            $words[] = mb_strtolower($data['part']);
        }

        foreach ((array) ($data['parts'] ?? []) as $part) {
            $words[] = (string) $part;
        }

        foreach ((array) ($data['sets'] ?? []) as $set) {
            $words[] = (string) ($set['name'] ?? '');
        }

        foreach ((array) ($data['sign_ups'] ?? []) as $signUp) {
            $words[] = (string) ($signUp['name'] ?? '');
            $words[] = mb_strtolower((string) ($signUp['part'] ?? ''));
            $words[] = (string) ($signUp['song'] ?? '');
        }

        $text = $this->text($data);

        return array_values(array_unique(array_filter($words, fn (string $word): bool => $word !== '' && str_contains($text, $word))));
    }

    /**
     * One new set names its songs; several are counted: "New set at Friday jam: Pop set, with
     * Valerie, Umbrella and 2 more" or "2 new sets at Friday jam: Pop set and Metal set".
     *
     * @param  array<string, mixed>  $data
     */
    private function newSets(array $data, string $jam): string
    {
        /** @var list<array{id: int, name: string, songs: list<string>}> $sets */
        $sets = $data['sets'] ?? [];

        if (count($sets) === 1) {
            return "New set at {$jam}: {$sets[0]['name']}, with ".self::listed($sets[0]['songs']);
        }

        return count($sets)." new sets at {$jam}: ".self::listed(array_column($sets, 'name'));
    }

    /**
     * "A", "A and B", "A, B and C", or "A, B and 2 more".
     *
     * @param  list<string>  $items
     */
    /**
     * The notice's title on a phone, where the second line says where it is: usually the notice
     * itself, but "Alter Bridge is looking for drums" for a set looking for performers.
     *
     * @param  array<string, mixed>  $data
     */
    public function phoneTitle(array $data): string
    {
        return match ($this) {
            self::LookingForPerformers => ($data['set'] ?? 'A set').' is looking for '.self::eitherOf($data['parts'] ?? []),
            default => $this->text($data),
        };
    }

    /**
     * Parts someone could take: "drums", "bass or keys", "drums, bass or keys", "drums, bass or 2 more parts".
     *
     * @param  list<string>  $parts
     */
    private static function eitherOf(array $parts): string
    {
        return match (true) {
            count($parts) <= 1 => $parts[0] ?? 'performers',
            count($parts) <= 3 => implode(', ', array_slice($parts, 0, -1)).' or '.end($parts),
            default => "{$parts[0]}, {$parts[1]} or ".(count($parts) - 2).' more parts',
        };
    }

    private static function listed(array $items): string
    {
        return match (true) {
            count($items) <= 1 => $items[0] ?? '',
            count($items) <= 3 => implode(', ', array_slice($items, 0, -1)).' and '.end($items),
            default => "{$items[0]}, {$items[1]} and ".(count($items) - 2).' more',
        };
    }

    /**
     * One sign-up names the part; several are grouped: "Jo, Ana and 2 others signed up on Sam's set".
     *
     * @param  array<string, mixed>  $data
     */
    private function signUps(array $data): string
    {
        /** @var list<array{name: string, part: string, song: string, freed?: string}> $signUps */
        $signUps = $data['sign_ups'] ?? [];

        if (count($signUps) === 1 && isset($signUps[0]['freed'])) {
            $freed = $signUps[0]['freed'];

            return "{$signUps[0]['name']} swapped to ".mb_strtolower($signUps[0]['part'])." on {$signUps[0]['song']}, so {$freed} ".(str_contains($freed, ' and ') ? 'are' : 'is').' free';
        }

        if (count($signUps) === 1) {
            return "{$signUps[0]['name']} signed up for ".mb_strtolower($signUps[0]['part'])." on {$signUps[0]['song']}";
        }

        $names = array_values(array_unique(array_column($signUps, 'name')));
        $who = match (true) {
            count($names) === 1 => $names[0],
            count($names) === 2 => "{$names[0]} and {$names[1]}",
            count($names) === 3 => "{$names[0]}, {$names[1]} and {$names[2]}",
            default => "{$names[0]}, {$names[1]} and ".(count($names) - 2).' others',
        };

        return "{$who} signed up on ".($data['set'] ?? 'your set');
    }
}
