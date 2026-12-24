<?php
/* Settings from the environment or .env, allowed origins, and the session cookie. */

if (!defined('AGRIHUB_APP')) {
    define('AGRIHUB_APP', true);
}

/**
 * Lightweight zero-dependency .env loader for PHP deployments
 * (Hostinger, Render, Railway, Docker, or local Apache/Nginx).
 */
function loadAgriHubEnv(string $envPath): void {
    if (!is_file($envPath) || !is_readable($envPath)) {
        return;
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!is_array($lines)) {
        return;
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || strpos($trimmed, '#') === 0 || strpos($trimmed, '=') === false) {
            continue;
        }

        [$key, $val] = explode('=', $trimmed, 2);
        $key = trim($key);
        $val = trim($val);

        if ($key === '') {
            continue;
        }

        // Strip matching single or double quotes
        if (
            (substr($val, 0, 1) === '"' && substr($val, -1) === '"') ||
            (substr($val, 0, 1) === "'" && substr($val, -1) === "'")
        ) {
            $val = substr($val, 1, -1);
        }

        if (getenv($key) === false && !array_key_exists($key, $_ENV)) {
            putenv("{$key}={$val}");
            $_ENV[$key] = $val;
            $_SERVER[$key] = $val;
        }
    }
}

loadAgriHubEnv(dirname(__DIR__) . '/.env');

function agriEnv(string $key, ?string $default = null): ?string {
    $val = getenv($key);
    if ($val !== false && $val !== '') {
        return $val;
    }
    if (isset($_ENV[$key]) && $_ENV[$key] !== '') {
        return (string)$_ENV[$key];
    }
    if (isset($_SERVER[$key]) && $_SERVER[$key] !== '') {
        return (string)$_SERVER[$key];
    }
    return $default;
}

function agriEnvBool(string $key, bool $default = false): bool {
    $raw = agriEnv($key);
    if ($raw === null) {
        return $default;
    }
    return in_array(strtolower(trim($raw)), ['1', 'true', 'yes', 'on'], true);
}

/**
 * Detect HTTPS accurately behind reverse proxies (Render, Railway, Cloudflare, Vercel)
 */
function isHttpsRequest(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        $proto = strtolower(trim(explode(',', (string)$_SERVER['HTTP_X_FORWARDED_PROTO'])[0]));
        if ($proto === 'https') {
            return true;
        }
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_SSL']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_SSL']) === 'on') {
        return true;
    }
    if (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) {
        return true;
    }
    return false;
}

// 1. Application constants
// Stored times are Bangladesh time unless APP_TIMEZONE says otherwise; the database session uses the same offset.
define('APP_ENV', strtolower(agriEnv('APP_ENV', 'development') ?: 'development'));
date_default_timezone_set(agriEnv('APP_TIMEZONE', 'Asia/Dhaka') ?: 'Asia/Dhaka');

// Errors go to the server log, never into a response.
ini_set('display_errors', PHP_SAPI === 'cli' ? '1' : '0');
ini_set('log_errors', '1');

// 2. User roles
define('ROLE_ADMIN', 'admin');
define('ROLE_FARMER', 'farmer');
define('ROLE_SUPPLIER', 'supplier');
define('ROLE_BUYER', 'buyer');

// 3. Origins that may call the API with a session cookie.
// Exact origins only: a pattern such as *.vercel.app would let anyone's site act as a signed-in member.
$corsOrigins = [];

$envCorsList = agriEnv('CORS_ALLOWED_ORIGINS', '');
if ($envCorsList !== null && $envCorsList !== '') {
    foreach (explode(',', $envCorsList) as $originItem) {
        $cleaned = rtrim(trim($originItem), '/');
        if ($cleaned !== '' && preg_match('#^https?://#i', $cleaned)) {
            $corsOrigins[] = $cleaned;
        }
    }
}

$frontendUrl = agriEnv('FRONTEND_URL', '');
if ($frontendUrl !== null && $frontendUrl !== '') {
    $cleanedFrontend = rtrim(trim($frontendUrl), '/');
    if (preg_match('#^https?://#i', $cleanedFrontend)) {
        $corsOrigins[] = $cleanedFrontend;
    }
}

// Include local development origins only outside strict production (or if explicitly listed above)
if (APP_ENV !== 'production') {
    $corsOrigins = array_merge($corsOrigins, [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost',
        'http://127.0.0.1'
    ]);
}

define('ALLOWED_CORS_ORIGINS', array_values(array_unique($corsOrigins)));

function isOriginAllowed(string $origin): bool {
    return in_array(rtrim(trim($origin), '/'), ALLOWED_CORS_ORIGINS, true);
}

/** The visitor's address. Behind a proxy (TRUST_PROXY=true) it is the last hop the proxy added. */
function clientIp(): string {
    if (agriEnvBool('TRUST_PROXY') && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $hops = array_map('trim', explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']));
        $ip = (string)end($hops);
        if (filter_var($ip, FILTER_VALIDATE_IP)) {
            return $ip;
        }
    }
    return (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

/**
 * Configure and start a hardened PHP session.
 * On HTTPS the cookie is SameSite=None; Secure, because the site and the API usually
 * live on different domains. Writes are protected by the Origin check in helpers/response.php.
 */
function startSecureSession(): void {
    if (session_status() === PHP_SESSION_NONE) {
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');

        $isHttps = isHttpsRequest();
        $secureCookie = agriEnvBool('SESSION_SECURE', $isHttps || APP_ENV === 'production');
        $sameSite = agriEnv('SESSION_SAMESITE', $secureCookie ? 'None' : 'Lax') ?: 'Lax';

        // Browsers reject SameSite=None unless Secure=true
        if (strcasecmp($sameSite, 'None') === 0 && !$secureCookie) {
            $sameSite = 'Lax';
        }

        $cookieParams = [
            'lifetime' => 0,
            'path'     => '/',
            'domain'   => agriEnv('SESSION_DOMAIN', '') ?: '',
            'secure'   => $secureCookie,
            'httponly' => true,
            'samesite' => $sameSite
        ];

        session_name('agrihub_session');
        session_set_cookie_params($cookieParams);
        session_start();
    }
}
