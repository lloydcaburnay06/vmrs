<?php

declare(strict_types=1);

namespace App\Repositories;

use InvalidArgumentException;
use PDO;

class UnitRepository extends BaseRepository
{
    protected function table(): string
    {
        return 'units';
    }

    /**
     * @return array<int, array{id: int, name: string}>
     */
    public function all(): array
    {
        $statement = $this->db->prepare('SELECT id, name FROM units ORDER BY name ASC');
        $statement->execute();

        return array_map(static fn(array $row): array => [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
        ], $statement->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * @return array{id: int, name: string}|null
     */
    public function findById(int $id): ?array
    {
        $statement = $this->db->prepare('SELECT id, name FROM units WHERE id = :id LIMIT 1');
        $statement->execute(['id' => $id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);

        if (!is_array($row)) {
            return null;
        }

        return [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
        ];
    }

    /**
     * @return array{id: int, name: string}|null
     */
    public function findByName(string $name): ?array
    {
        $statement = $this->db->prepare('SELECT id, name FROM units WHERE LOWER(name) = LOWER(:name) LIMIT 1');
        $statement->execute(['name' => trim($name)]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);

        if (!is_array($row)) {
            return null;
        }

        return [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
        ];
    }

    public function findOrCreateByName(string $name): int
    {
        $trimmed = trim($name);
        if ($trimmed === '') {
            throw new InvalidArgumentException('Unit name cannot be empty.');
        }

        $existing = $this->findByName($trimmed);
        if ($existing !== null) {
            return (int) $existing['id'];
        }

        $statement = $this->db->prepare('INSERT INTO units (name) VALUES (:name)');
        $statement->execute(['name' => $trimmed]);

        return (int) $this->db->lastInsertId();
    }
}
