<?php

declare(strict_types=1);

namespace App\Core;

class Response
{
    public static function json(array $payload, int $statusCode = 200): void
    {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: same-origin');

        if (isset($_SESSION['_csrf_token']) && is_string($_SESSION['_csrf_token']) && $_SESSION['_csrf_token'] !== '') {
            header('X-CSRF-Token: ' . $_SESSION['_csrf_token']);
        }

        echo json_encode($payload, JSON_THROW_ON_ERROR);
    }

    public static function redirect(string $url): void
    {
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Location: ' . $url);
        exit;
    }
}
