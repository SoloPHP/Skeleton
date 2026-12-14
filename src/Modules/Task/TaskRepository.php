<?php

declare(strict_types=1);

namespace App\Modules\Task;

use App\Http\Exceptions\ConflictException;
use App\Modules\Task\Models\Subtask;
use App\Modules\Task\Models\Task;
use DateTimeImmutable;
use Solo\Repository\MappedRepository;
use Solo\Repository\Mapping;
use Solo\Repository\Type;
use Solo\Repository\UniqueConstraintViolationException;

/**
 * The `tasks` table. MappedRepository gives the reads and writes; the subclass
 * names the mapping and adds what every write needs: its timestamps, and a
 * subtask list the column can read back.
 *
 * @extends MappedRepository<Task>
 */
final readonly class TaskRepository extends MappedRepository
{
    /** @return Mapping<Task> */
    public static function mapping(): Mapping
    {
        return new Mapping(
            table: 'tasks',
            columns: [
                'id' => Type::Integer,
                'uuid' => Type::String,
                'title' => Type::String,
                'done' => Type::Boolean,
                'subtasks' => Type::Json,
                'created_at' => Type::DateTime,
                'updated_at' => Type::DateTime,
            ],
            hydrate: self::hydrate(...),
        );
    }

    /** @param array<string, mixed> $row A row the column types above have already converted to PHP values */
    private static function hydrate(array $row): Task
    {
        /**
         * @var array{
         *     id: int,
         *     uuid: string,
         *     title: string,
         *     done: bool,
         *     subtasks: list<array{title: string, done: bool}>,
         *     created_at: DateTimeImmutable,
         *     updated_at: DateTimeImmutable,
         * } $row
         */
        return new Task(
            id: $row['id'],
            uuid: $row['uuid'],
            title: $row['title'],
            done: $row['done'],
            subtasks: array_map(Subtask::fromRow(...), $row['subtasks']),
            createdAt: $row['created_at'],
            updatedAt: $row['updated_at'],
        );
    }

    /** @param array<string, mixed> $fields */
    public function create(array $fields): Task
    {
        $now = new DateTimeImmutable();
        // `subtasks` is NOT NULL, and a caller that has no list to write sends none
        $fields = $this->withSubtaskDefaults($fields + ['subtasks' => []])
            + ['created_at' => $now, 'updated_at' => $now];

        try {
            return $this->insertAndFetch($fields);
        } catch (UniqueConstraintViolationException) {
            // The `unique` rule passed, so another row took the value in between
            throw new ConflictException();
        }
    }

    /** @param array<string, mixed> $changes Only the fields to change */
    public function change(Task $task, array $changes): Task
    {
        if ($changes === []) {
            return $task;
        }

        try {
            return $this->updateAndFetch(
                $task->id,
                $this->withSubtaskDefaults($changes) + ['updated_at' => new DateTimeImmutable()],
            );
        } catch (UniqueConstraintViolationException) {
            throw new ConflictException();
        }
    }

    /**
     * Fills in the subtask defaults a partial input leaves out, so that what is
     * written is what hydrate() reads.
     *
     * @param array<string, mixed> $fields
     * @return array<string, mixed>
     */
    private function withSubtaskDefaults(array $fields): array
    {
        if (!array_key_exists('subtasks', $fields)) {
            return $fields;
        }

        $subtasks = $fields['subtasks'];

        // A partial input exports a list the client did not send as null, and
        // an empty list is what no list means to the column
        if ($subtasks === null) {
            $fields['subtasks'] = [];

            return $fields;
        }

        if (is_array($subtasks)) {
            /** @var list<array{title: string, done?: bool}> $subtasks */
            $fields['subtasks'] = Subtask::rows($subtasks);
        }

        return $fields;
    }
}
