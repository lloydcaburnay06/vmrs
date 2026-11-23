<?php

declare(strict_types=1);

return [
    'name' => getenv('VMRS_APP_NAME') ?: 'VMRS Admin',
    'env' => getenv('VMRS_ENV') ?: 'production',
    'timezone' => getenv('VMRS_TIMEZONE') ?: 'Asia/Manila',
    'api_base_url' => getenv('VMRS_API_BASE_URL') ?: '',
];
