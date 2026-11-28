<?php

declare(strict_types=1);

use Demo\Inspector;
use Solo\Router\RouteCollector;

return function (RouteCollector $r): void {
    (require __DIR__ . '/../../config/routes.php')($r);
    $r->get('/__demo/inspect', [Inspector::class, 'inspect']);
    $r->get('/__demo/container', [Inspector::class, 'container']);
    $r->get('/__demo/environment', [Inspector::class, 'environment']);
    $r->post('/__demo/log', [Inspector::class, 'log']);
};
