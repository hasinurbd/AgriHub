<?php
/**
 * Included first by every endpoint: CORS, cross-site write protection, session,
 * JSON replies, sign-in and role checks, rate limits, idempotent retries, audit log.
 */

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../config/database.php';

const MAX_BODY_BYTES = 3 * 1024 * 1024;

set_exception_handler(function (Throwable $e): void {
    error_log('AgriHub API: ' . get_class($e) . ': ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine());
    if ($e instanceof DatabaseUnavailable) {
        $GLOBALS['idempotency'] = false;
        sendJsonResponse(false, null, 'The service is temporarily unavailable. Please try again shortly.', 503, ['code' => 'BACKEND_OFFLINE']);
    }
    $pdo = Database::getConnection();
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    sendJsonResponse(false, null, 'Something went wrong on our side. Please try again.', 500);
});

$requestOrigin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
$sameOrigin = $requestOrigin !== '' && parse_url($requestOrigin, PHP_URL_HOST) !== null
    && strcasecmp(
        (string)preg_replace('#^https?://#i', '', $requestOrigin),
        (string)($_SERVER['HTTP_HOST'] ?? '')
    ) === 0;
$originAllowed = $sameOrigin || ($requestOrigin !== '' && isOriginAllowed($requestOrigin));

header('Vary: Origin');
header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

if ($originAllowed) {
    header("Access-Control-Allow-Origin: {$requestOrigin}");
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Idempotency-Key, X-Agrihub-Member, ngrok-skip-browser-warning');
    header('Access-Control-Expose-Headers: Retry-After');
    header('Access-Control-Max-Age: 86400');
}

if (requestMethod() === 'OPTIONS') {
    http_response_code($requestOrigin !== '' && !$originAllowed ? 403 : 204);
    exit;
}

// A browser always names the origin of a cross-site write, so an unknown one is refused before the cookie is read.
if (!in_array(requestMethod(), ['GET', 'HEAD'], true)) {
    $crossSite = $requestOrigin === '' && ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site';
    if ($crossSite || ($requestOrigin !== '' && !$originAllowed)) {
        sendJsonResponse(false, null, 'This site is not allowed to make changes here.', 403);
    }
}

startSecureSession();

function requestMethod(): string {
    return strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
}

function requireMethod(string ...$methods): void {
    if (!in_array(requestMethod(), $methods, true)) {
        header('Allow: ' . implode(', ', $methods));
        sendJsonResponse(false, null, 'Method not allowed. Use ' . implode(' or ', $methods) . '.', 405);
    }
}

/** Sends the reply and ends the request. */
function sendJsonResponse(bool $success, $data = null, string $message = '', int $statusCode = 200, array $extra = []): void {
    $encode = fn($data): string => (string)json_encode([
        'success'   => $success,
        'message'   => $message,
        'data'      => $data,
        'timestamp' => date('Y-m-d H:i:s')
    ] + $extra, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);

    // The stored reply would keep a new member's password readable, so a retry is answered without it.
    $kept = is_array($data) ? array_diff_key($data, ['temporary_password' => true]) : $data;
    finishIdempotentRequest($success, $statusCode, $encode($kept));
    http_response_code($statusCode);
    echo $encode($data);
    exit;
}

/** The JSON body. Forms are not accepted, so a plain HTML form elsewhere cannot post here. */
function getJsonInput(): array {
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > MAX_BODY_BYTES) {
        sendJsonResponse(false, null, 'The request is too large.', 413);
    }
    $raw = (string)file_get_contents('php://input', false, null, 0, MAX_BODY_BYTES + 1);
    if ($raw === '') {
        return [];
    }
    if (stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') === false) {
        sendJsonResponse(false, null, 'Send the request as JSON.', 415);
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        sendJsonResponse(false, null, 'The request body is not valid JSON.', 400);
    }
    return $decoded;
}

/** A trimmed string field, cut to nothing if it is not text. */
function textField(array $input, string $key, string $default = ''): string {
    $value = $input[$key] ?? $default;
    return is_string($value) || is_int($value) || is_float($value) ? trim((string)$value) : $default;
}

/** A finite number, or null when it is missing or not a number. */
function numberField(array $input, string $key): ?float {
    $value = $input[$key] ?? null;
    if (is_bool($value) || !is_numeric($value) || !is_finite((float)$value)) {
        return null;
    }
    return (float)$value;
}

function isDateText(?string $text): bool {
    if ($text === null || $text === '') {
        return true;
    }
    $date = DateTime::createFromFormat('!Y-m-d', $text);
    return $date !== false && $date->format('Y-m-d') === $text;
}

/** For LIKE: % and _ typed by a person match themselves. */
function likePattern(string $text): string {
    return '%' . addcslashes($text, '\\%_') . '%';
}

function failValidation(array $errors): void {
    sendJsonResponse(false, ['errors' => $errors], implode(' ', $errors), 422);
}

/* ---------- Sign-in ---------- */

/** Changes whenever the password does, so other sessions end after a reset. */
function passwordStamp(string $passwordHash): string {
    return substr(hash('sha256', $passwordHash), 0, 24);
}

function beginSession(array $user): void {
    session_regenerate_id(true);
    $_SESSION = [
        'user_id'  => (int)$user['id'],
        'pw_stamp' => passwordStamp($user['password_hash'])
    ];
}

function destroyAuthSession(): void {
    $_SESSION = [];
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires'  => time() - 42000,
        'path'     => $params['path'],
        'domain'   => $params['domain'],
        'secure'   => $params['secure'],
        'httponly' => true,
        'samesite' => $params['samesite'] ?: 'Lax'
    ]);
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

/** True when the page was opened by another member than the one signed in now: a second tab changed the account. */
function pageIsAnotherMembers(): bool {
    $page = (string)($_SERVER['HTTP_X_AGRIHUB_MEMBER'] ?? '');
    return $page !== '' && !empty($_SESSION['user_id']) && $page !== (string)(int)$_SESSION['user_id'];
}

/** The signed-in member as stored now, or null. Role and verification are never taken from the session. */
function currentMember(): ?array {
    static $member = false;
    if ($member !== false) {
        return $member;
    }
    $member = null;
    if (empty($_SESSION['user_id']) || pageIsAnotherMembers()) {
        return null;
    }
    $stmt = Database::getConnection()->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([(int)$_SESSION['user_id']]);
    $row = $stmt->fetch();
    if (!$row || !hash_equals(passwordStamp($row['password_hash']), (string)($_SESSION['pw_stamp'] ?? ''))) {
        destroyAuthSession();
        return null;
    }
    $row['id'] = (int)$row['id'];
    $row['is_verified'] = (bool)$row['is_verified'];
    return $member = $row;
}

/** What a member may see about their own account. */
function publicMember(array $user): array {
    return [
        'id'            => (int)$user['id'],
        'role'          => $user['role'],
        'full_name'     => $user['full_name'],
        'email'         => $user['email'],
        'phone'         => $user['phone'],
        'business_name' => $user['business_name'],
        'tax_or_nid_no' => $user['tax_or_nid_no'],
        'address'       => $user['address'],
        'is_verified'   => (bool)$user['is_verified'],
        'created_at'    => $user['created_at']
    ];
}

function requireAuth(): array {
    $member = currentMember();
    if (!$member) {
        if (pageIsAnotherMembers()) {
            sendJsonResponse(false, null, 'Another account has signed in to this browser since this page was opened. Sign in again.', 401, ['code' => 'other_account']);
        }
        sendJsonResponse(false, null, 'Please sign in first.', 401);
    }
    return $member;
}

/** Requires one of the roles. A write that carries X-Idempotency-Key is answered from the stored reply when it was already done. */
function requireRole(string ...$roles): array {
    $member = requireAuth();
    if ($roles && !in_array($member['role'], $roles, true)) {
        sendJsonResponse(false, null, 'Your account cannot do this.', 403);
    }
    beginIdempotentRequest($member['id']);
    return $member;
}

/** Farmers and carriers trade only after an admin has checked them. */
function requireVerified(array $member): void {
    if (!$member['is_verified'] && in_array($member['role'], ['farmer', 'supplier'], true)) {
        sendJsonResponse(false, null, 'We check new farmers and carriers first. You can do this once your account is verified.', 403, ['code' => 'unverified']);
    }
}

/* ---------- Safe retries ---------- */

function beginIdempotentRequest(int $userId): void {
    $key = trim((string)($_SERVER['HTTP_X_IDEMPOTENCY_KEY'] ?? ''));
    if ($key === '' || requestMethod() === 'GET' || isset($GLOBALS['idempotency'])) {
        return;
    }
    if (strlen($key) > 120) {
        sendJsonResponse(false, null, 'The idempotency key is too long.', 422);
    }
    $endpoint = substr(requestMethod() . ' ' . ($_SERVER['SCRIPT_NAME'] ?? ''), 0, 160);
    $pdo = Database::getConnection();

    // Old keys go, and so does a request that died before it could answer.
    $pdo->prepare('DELETE FROM idempotency_keys WHERE created_at < NOW() - INTERVAL 7 DAY OR (status_code IS NULL AND created_at < NOW() - INTERVAL 2 MINUTE)')->execute();

    $claim = $pdo->prepare('INSERT IGNORE INTO idempotency_keys (user_id, idempotency_key, endpoint, created_at) VALUES (?, ?, ?, NOW())');
    $claim->execute([$userId, $key, $endpoint]);
    if ($claim->rowCount() === 1) {
        $GLOBALS['idempotency'] = [$userId, $key];
        return;
    }

    $stmt = $pdo->prepare('SELECT endpoint, status_code, response FROM idempotency_keys WHERE user_id = ? AND idempotency_key = ?');
    $stmt->execute([$userId, $key]);
    $done = $stmt->fetch();
    if (!$done || $done['status_code'] === null) {
        sendJsonResponse(false, null, 'This request is already being processed.', 409, ['code' => 'in_progress']);
    }
    if ($done['endpoint'] !== $endpoint) {
        sendJsonResponse(false, null, 'This idempotency key was used for a different request.', 422);
    }
    http_response_code((int)$done['status_code']);
    header('Idempotency-Replayed: true');
    echo $done['response'];
    exit;
}

/** Keeps a successful reply for retries; a failed request may be tried again with the same key. */
function finishIdempotentRequest(bool $success, int $statusCode, string $body): void {
    if (empty($GLOBALS['idempotency'])) {
        return;
    }
    [$userId, $key] = $GLOBALS['idempotency'];
    $GLOBALS['idempotency'] = false;
    try {
        $pdo = Database::getConnection();
        if ($success) {
            $pdo->prepare('UPDATE idempotency_keys SET status_code = ?, response = ? WHERE user_id = ? AND idempotency_key = ?')
                ->execute([$statusCode, $body, $userId, $key]);
        } else {
            // Left open, the transaction would take the key's removal back with it.
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $pdo->prepare('DELETE FROM idempotency_keys WHERE user_id = ? AND idempotency_key = ?')->execute([$userId, $key]);
        }
    } catch (Throwable $e) {
        error_log('AgriHub idempotency: ' . $e->getMessage());
    }
}

/* ---------- Rate limits ---------- */

/** Counts one attempt and stops the request when there have been more than $max in the window. */
function limitRate(string $name, string $subject, int $max, int $windowSeconds): void {
    $pdo = Database::getConnection();
    $bucket = hash('sha256', "{$name}|{$subject}");
    $pdo->prepare(
        'INSERT INTO rate_limits (bucket, hits, window_started_at) VALUES (?, 1, NOW())
         ON DUPLICATE KEY UPDATE
            hits = IF(window_started_at < NOW() - INTERVAL ? SECOND, 1, hits + 1),
            window_started_at = IF(window_started_at < NOW() - INTERVAL ? SECOND, NOW(), window_started_at)'
    )->execute([$bucket, $windowSeconds, $windowSeconds]);

    $stmt = $pdo->prepare('SELECT hits, TIMESTAMPDIFF(SECOND, window_started_at, NOW()) AS age FROM rate_limits WHERE bucket = ?');
    $stmt->execute([$bucket]);
    $row = $stmt->fetch();
    if ($row && (int)$row['hits'] > $max) {
        $wait = max(1, $windowSeconds - (int)$row['age']);
        header("Retry-After: {$wait}");
        $minutes = (int)ceil($wait / 60);
        sendJsonResponse(false, null, "Too many attempts. Please try again in {$minutes} minute" . ($minutes === 1 ? '' : 's') . '.', 429);
    }
    if (random_int(1, 200) === 1) {
        $pdo->exec('DELETE FROM rate_limits WHERE window_started_at < NOW() - INTERVAL 1 DAY');
    }
}

function clearRate(string $name, string $subject): void {
    Database::getConnection()->prepare('DELETE FROM rate_limits WHERE bucket = ?')->execute([hash('sha256', "{$name}|{$subject}")]);
}

/* ---------- Audit log ---------- */

/** Records who did what. A failure here is logged and never stops the request. */
function recordAuditLog(PDO $pdo, ?int $userId, string $action, array $details = []): void {
    try {
        $pdo->prepare('INSERT INTO audit_logs (user_id, action, ip_address, user_agent, details) VALUES (?, ?, ?, ?, ?)')
            ->execute([
                $userId,
                $action,
                clientIp(),
                mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? 'Unknown'), 0, 255),
                json_encode($details, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE)
            ]);
    } catch (Throwable $e) {
        error_log('AgriHub audit log: ' . $e->getMessage());
    }
}

/** An audit row in the shape the admin console reads. */
function formatAuditLog(array $row): array {
    return [
        'id'         => (int)$row['id'],
        'action'     => $row['action'],
        'ip_address' => $row['ip_address'],
        'user'       => $row['user_id'] ? [
            'id'    => (int)$row['user_id'],
            'name'  => $row['full_name'],
            'email' => $row['email'],
            'role'  => $row['role']
        ] : null,
        'details'    => $row['details'] ? json_decode($row['details'], true) : null,
        'created_at' => $row['created_at']
    ];
}

function fetchAuditLogs(PDO $pdo, int $limit): array {
    $rows = $pdo->query(
        'SELECT a.*, u.full_name, u.email, u.role
         FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC LIMIT ' . $limit
    )->fetchAll();
    return array_map('formatAuditLog', $rows);
}
