<?php

declare(strict_types=1);

namespace App\Controllers\Api;

use App\Core\Response;
use App\Repositories\UnitRepository;

class UnitsController
{
    public function __construct(private readonly UnitRepository $unitRepository)
    {
    }

    public function index(): void
    {
        Response::json(['data' => $this->unitRepository->all()]);
    }
}
