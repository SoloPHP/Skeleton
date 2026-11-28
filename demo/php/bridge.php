<?php

declare(strict_types=1);

use App\Database\Migrator;
use Nyholm\Psr7\ServerRequest;
use Nyholm\Psr7\Stream;

$app = require __DIR__ . '/bootstrap.php';
$app->container->get(Migrator::class)->run();

// JSON is data, never interpolated into PHP source or evaluated.
$input = json_decode(file_get_contents('/request.json'), true, 512, JSON_THROW_ON_ERROR);
$request = new ServerRequest($input['method'], $input['path']);
parse_str($request->getUri()->getQuery(), $query);
$request = $request->withQueryParams($query);
if (isset($input['body'])) {
    $request = $request->withHeader('Content-Type', 'application/json')
        ->withBody(Stream::create($input['body']));
}

// Includes the actual HTTP emitter. PHP.wasm captures status, headers and body.
$app->run($request);
