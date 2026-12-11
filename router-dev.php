<?php
declare(strict_types=1);

$uri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
$path = (string) (parse_url($uri, PHP_URL_PATH) ?: '/');

// Bloqueia acesso direto a configs locais e ao router
if (preg_match('#^/(config\.[^/]+\.php|router-dev\.php)$#i', $path)) {
    http_response_code(403);
    exit('Forbidden');
}

// Rewrite: /api/rest/v1/{table} -> api/rest-v1.php?table={table}
if (preg_match('#^/api/rest/v1/([a-zA-Z0-9_]+)/?$#', $path, $m)) {
    $_GET['table'] = $m[1];
    require __DIR__ . '/api/rest-v1.php';
    return true;
}

// Rewrite: /reg -> reg.html
if (preg_match('#^/reg/?$#', $path)) {
    require __DIR__ . '/reg.html';
    return true;
}

// Arquivos HTML, CSS e JS locais: desativa cache para refletir edições na hora
$file = __DIR__ . ($path === '/' ? '/index.html' : $path);
if (is_file($file) && preg_match('#\.(html|css|js)$#i', $file, $ext)) {
    $e = strtolower($ext[1]);
    $mime = $e === 'css' ? 'text/css' : ($e === 'js' ? 'application/javascript' : 'text/html');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    header('Content-Type: ' . $mime . '; charset=utf-8');
    readfile($file);
    return true;
}

return false;
