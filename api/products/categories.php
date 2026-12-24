<?php
/* GET /products/categories.php */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET');

$rows = Database::getConnection()->query(
    "SELECT c.id, c.name, c.slug, c.description, c.created_at, COUNT(p.id) AS product_count
     FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.status <> 'archived'
     GROUP BY c.id, c.name, c.slug, c.description, c.created_at ORDER BY c.id"
)->fetchAll();

sendJsonResponse(true, array_map(fn($c) => [
    'id'            => (int)$c['id'],
    'name'          => $c['name'],
    'slug'          => $c['slug'],
    'description'   => $c['description'] ?? '',
    'created_at'    => $c['created_at'],
    'product_count' => (int)$c['product_count']
], $rows), 'Categories.');
