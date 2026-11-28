<?php

declare(strict_types=1);

use Solo\Application\Application;
use Solo\Application\Config;
use Solo\Dotenv\Dotenv;

require_once __DIR__ . '/../../vendor/autoload.php';
require_once __DIR__ . '/Inspector.php';

$basePath = dirname(__DIR__, 2);
Dotenv::load($basePath, ['.env']);
date_default_timezone_set(Dotenv::string('APP_TIMEZONE', 'UTC'));

// Use Skeleton's real providers, middleware and routes. Only the demo's
// inspection endpoints and temporary filesystem are specific to the playground.
return new Application(new Config(
    basePath: $basePath,
    routesPath: __DIR__ . '/routes.php',
    providers: require $basePath . '/config/providers.php',
    middleware: require $basePath . '/config/middleware.php',
    routesCachePath: null,
));
