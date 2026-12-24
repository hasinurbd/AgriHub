<?php
/* GET /admin/audit_logs.php?limit=50: admin only. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET');
requireRole('admin');

$limit = min(500, max(1, (int)($_GET['limit'] ?? 50)));
sendJsonResponse(true, fetchAuditLogs(Database::getConnection(), $limit), 'Activity.');
