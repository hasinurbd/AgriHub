<?php
/* POST /auth/logout.php: ends the session. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST');

$userId = (int)($_SESSION['user_id'] ?? 0);
destroyAuthSession();
if ($userId) {
    try {
        recordAuditLog(Database::getConnection(), $userId, 'USER_LOGOUT');
    } catch (DatabaseUnavailable $e) {
        // Signing out must work even when the database does not.
    }
}
sendJsonResponse(true, null, 'Signed out.');
