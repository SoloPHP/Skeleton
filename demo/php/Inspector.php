<?php

declare(strict_types=1);

namespace Demo;

use App\Http\JsonResponse;
use App\Modules\Task\TaskController;
use Doctrine\DBAL\Connection;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Log\LoggerInterface;
use Solo\Application\Config;
use Solo\Contracts\Container\WritableContainerInterface;
use Solo\Dotenv\Dotenv;

final readonly class Inspector
{
    public function __construct(
        private WritableContainerInterface $container,
        private Connection $connection,
        private LoggerInterface $logger,
        private Config $config,
    ) {
    }

    public function inspect(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        return JsonResponse::data($response, [
            'php' => PHP_VERSION,
            'packages' => json_decode(file_get_contents(__DIR__ . '/../packages.json'), true, 512, JSON_THROW_ON_ERROR),
            'container' => $this->services(),
            'environment' => $this->configuration(),
            'database' => $this->connection->fetchAllAssociative('SELECT * FROM tasks ORDER BY id DESC LIMIT 100'),
            'log' => $this->logTail(),
        ]);
    }

    public function container(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        return JsonResponse::data($response, $this->services());
    }

    public function environment(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        return JsonResponse::data($response, $this->configuration());
    }

    public function log(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        $this->logger->info('Hello from {package}', ['package' => 'Solo Logger', 'demo' => true]);

        return JsonResponse::data($response, ['log' => $this->logTail()]);
    }

    /** @return array<string, string|bool> */
    private function services(): array
    {
        $controller = $this->container->get(TaskController::class);

        return [
            'controller' => $controller::class,
            'same_instance' => $controller === $this->container->get(TaskController::class),
            'logger' => $this->logger::class,
            'connection' => $this->connection::class,
        ];
    }

    /** @return array<string, string|bool> */
    private function configuration(): array
    {
        return [
            'APP_NAME' => Dotenv::string('APP_NAME'),
            'APP_DEBUG' => Dotenv::bool('APP_DEBUG'),
            'DB_DRIVER' => Dotenv::string('DB_DRIVER'),
            'LOG_LEVEL' => Dotenv::string('LOG_LEVEL'),
        ];
    }

    private function logTail(): string
    {
        $file = $this->config->basePath . '/storage/logs/demo.log';

        return is_file($file) ? (string) file_get_contents($file, offset: max(0, filesize($file) - 8192)) : '';
    }
}
