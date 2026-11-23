<?php

declare(strict_types=1);

namespace App\Services;

use JsonException;
use RuntimeException;

class LoginThrottle
{
    private const DEFAULT_MAX_ATTEMPTS = 5;
    private const DEFAULT_WINDOW_SECONDS = 900;

    public function __construct(
        private readonly string $storagePath = __DIR__ . '/../../storage/security/login-attempts.json',
        private readonly int $maxAttempts = self::DEFAULT_MAX_ATTEMPTS,
        private readonly int $windowSeconds = self::DEFAULT_WINDOW_SECONDS,
    ) {
    }

    public function isBlocked(string $email, string $ipAddress): bool
    {
        $attempts = $this->loadAttempts();
        $key = $this->key($email, $ipAddress);

        return count($attempts[$key] ?? []) >= $this->maxAttempts;
    }

    public function recordFailure(string $email, string $ipAddress): void
    {
        $attempts = $this->loadAttempts();
        $key = $this->key($email, $ipAddress);

        $attempts[$key] = $this->pruneAttempts($attempts[$key] ?? []);
        $attempts[$key][] = time();

        $this->saveAttempts($attempts);
    }

    public function clear(string $email, string $ipAddress): void
    {
        $attempts = $this->loadAttempts();
        $key = $this->key($email, $ipAddress);

        if (isset($attempts[$key])) {
            unset($attempts[$key]);
            $this->saveAttempts($attempts);
        }
    }

    public function isRegistrationBlocked(string $ipAddress): bool
    {
        return $this->isBlocked('__register__', $ipAddress);
    }

    public function recordRegistrationFailure(string $ipAddress): void
    {
        $this->recordFailure('__register__', $ipAddress);
    }

    public function clearRegistration(string $ipAddress): void
    {
        $this->clear('__register__', $ipAddress);
    }

    /**
     * @return array<string, array<int, int>>
     */
    private function loadAttempts(): array
    {
        if (!is_file($this->storagePath)) {
            return [];
        }

        $contents = file_get_contents($this->storagePath);
        if (!is_string($contents) || trim($contents) === '') {
            return [];
        }

        try {
            $decoded = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            return [];
        }

        if (!is_array($decoded)) {
            return [];
        }

        $now = time();
        $result = [];
        foreach ($decoded as $key => $attempts) {
            if (!is_string($key) || !is_array($attempts)) {
                continue;
            }

            $filtered = [];
            foreach ($attempts as $attempt) {
                $timestamp = is_int($attempt) ? $attempt : (is_numeric($attempt) ? (int) $attempt : 0);
                if ($timestamp > 0 && ($now - $timestamp) <= $this->windowSeconds) {
                    $filtered[] = $timestamp;
                }
            }

            if ($filtered !== []) {
                $result[$key] = $filtered;
            }
        }

        return $result;
    }

    /**
     * @param array<string, array<int, int>> $attempts
     */
    private function saveAttempts(array $attempts): void
    {
        $directory = dirname($this->storagePath);
        if (!is_dir($directory) && !mkdir($directory, 0775, true) && !is_dir($directory)) {
            throw new RuntimeException('Unable to create login throttle storage directory.');
        }

        $encoded = json_encode($attempts, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT);
        file_put_contents($this->storagePath, $encoded, LOCK_EX);
    }

    /**
     * @param array<int, int> $attempts
     * @return array<int, int>
     */
    private function pruneAttempts(array $attempts): array
    {
        $cutoff = time() - $this->windowSeconds;

        return array_values(array_filter(
            $attempts,
            static fn(int $timestamp): bool => $timestamp >= $cutoff
        ));
    }

    private function key(string $email, string $ipAddress): string
    {
        return hash('sha256', strtolower(trim($email)) . '|' . trim($ipAddress));
    }
}
