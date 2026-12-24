<?php
/* GET /products/index.php?category_id=&farmer_id=&status=&is_organic=&search=
   Archived lots are shown only to admins and to the farmer who owns them. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/catalog.php';
requireMethod('GET');

$pdo = Database::getConnection();
$member = currentMember();
$where = [];
$params = [];
if (($member['role'] ?? '') !== 'admin') {
    $where[] = "(p.status <> 'archived' OR p.farmer_id = ?)";
    $params[] = $member['id'] ?? 0;
}
sendJsonResponse(true, listProducts($pdo, $_GET, $where, $params), 'Lots.');
