<?php
/* GET /auth/me.php: the signed-in member, or 401. Also the site's reachability check. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET');

Database::getConnection();
sendJsonResponse(true, publicMember(requireAuth()), 'Signed in.');
