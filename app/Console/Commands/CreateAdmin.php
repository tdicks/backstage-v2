<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

use function Laravel\Prompts\password;
use function Laravel\Prompts\text;

#[Signature('app:create-admin {--name= : The admin\'s name} {--email= : The admin\'s email address}')]
#[Description('Create an admin account, or make an existing account an admin')]
class CreateAdmin extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $email = $this->option('email') ?: text(label: 'Email address', required: true);

        if (Validator::make(['email' => $email], ['email' => ['required', 'email']])->fails()) {
            $this->components->error("\"{$email}\" isn't a valid email address.");

            return self::FAILURE;
        }

        $existing = User::query()->where('email', $email)->first();

        if ($existing !== null) {
            return $this->promote($existing);
        }

        $name = $this->option('name') ?: text(label: 'Name', required: true);
        [$password, $wasGenerated] = $this->choosePassword();

        $user = new User(['name' => $name, 'email' => $email, 'password' => $password]);
        $user->is_admin = true;
        $user->email_verified_at = now();
        $user->save();

        $this->components->info("Created admin account for {$email}.");

        if ($wasGenerated) {
            $this->components->warn('Generated password (shown once, change it after logging in):');
            $this->line($password);
        }

        return self::SUCCESS;
    }

    private function promote(User $user): int
    {
        if ($user->is_admin) {
            $this->components->info("{$user->email} is already an admin. Nothing changed.");

            return self::SUCCESS;
        }

        $user->is_admin = true;
        $user->save();

        $this->components->info("{$user->email} is now an admin. Their password is unchanged.");

        return self::SUCCESS;
    }

    /**
     * Ask for a password when someone is at the keyboard; otherwise generate one.
     *
     * @return array{0: string, 1: bool}
     */
    private function choosePassword(): array
    {
        if (! $this->input->isInteractive()) {
            return [Str::password(20), true];
        }

        $password = password(
            label: 'Password',
            required: true,
            validate: fn (string $value): ?string => strlen($value) < 12 ? 'Use at least 12 characters.' : null,
            hint: 'At least 12 characters.',
        );

        return [$password, false];
    }
}
