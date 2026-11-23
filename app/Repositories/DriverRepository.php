<?php

declare(strict_types=1);

namespace App\Repositories;

use PDO;
use RuntimeException;

class DriverRepository
{
    public function __construct(private readonly PDO $db)
    {
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function all(): array
    {
        $sql = "SELECT u.id, u.employee_no, u.first_name, u.last_name, u.email, u.phone, u.status,
                       dp.dl_id_number, dp.license_expiry, dp.assignment_type, u.created_at, u.updated_at
                FROM users u
                INNER JOIN roles r ON r.id = u.role_id AND r.name = 'driver'
                LEFT JOIN driver_profiles dp ON dp.user_id = u.id
                ORDER BY u.id DESC";

        return $this->db->query($sql)->fetchAll();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function find(int $id): ?array
    {
        $sql = "SELECT u.id, u.employee_no, u.first_name, u.last_name, u.email, u.phone, u.status,
                       dp.dl_id_number, dp.license_expiry, dp.assignment_type, u.created_at, u.updated_at
                FROM users u
                INNER JOIN roles r ON r.id = u.role_id AND r.name = 'driver'
                LEFT JOIN driver_profiles dp ON dp.user_id = u.id
                WHERE u.id = :id
                LIMIT 1";

        $statement = $this->db->prepare($sql);
        $statement->bindValue(':id', $id, PDO::PARAM_INT);
        $statement->execute();
        $row = $statement->fetch();

        return is_array($row) ? $row : null;
    }

    /**
     * @param array<string, mixed> $input
     */
    public function create(array $input): int
    {
        $driverRoleId = $this->getDriverRoleId();

        $this->db->beginTransaction();

        try {
            $statement = $this->db->prepare(
                'INSERT INTO users (role_id, employee_no, first_name, last_name, email, password_hash, phone, status)
                 VALUES (:role_id, :employee_no, :first_name, :last_name, :email, :password_hash, :phone, :status)'
            );
            $statement->bindValue(':role_id', $driverRoleId, PDO::PARAM_INT);
            $statement->bindValue(':employee_no', $input['employee_no']);
            $statement->bindValue(':first_name', $input['first_name']);
            $statement->bindValue(':last_name', $input['last_name']);
            $statement->bindValue(':email', $input['email']);
            $statement->bindValue(':password_hash', $input['password_hash']);
            $statement->bindValue(':phone', $input['phone']);
            $statement->bindValue(':status', $input['status']);
            $statement->execute();

            $userId = (int) $this->db->lastInsertId();

            $profileStatement = $this->db->prepare(
                'INSERT INTO driver_profiles (user_id, dl_id_number, license_expiry, assignment_type)
                 VALUES (:user_id, :dl_id_number, :license_expiry, :assignment_type)'
            );
            $profileStatement->bindValue(':user_id', $userId, PDO::PARAM_INT);
            $profileStatement->bindValue(':dl_id_number', $input['dl_id_number']);
            $profileStatement->bindValue(':license_expiry', $input['license_expiry']);
            $profileStatement->bindValue(':assignment_type', $input['assignment_type']);
            $profileStatement->execute();

            $this->db->commit();

            return $userId;
        } catch (\Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
    }

    /**
     * @param array<string, mixed> $input
     */
    public function update(int $id, array $input): void
    {
        $driverRoleId = $this->getDriverRoleId();

        $this->db->beginTransaction();

        try {
            $sql = 'UPDATE users
                    SET role_id = :role_id,
                        employee_no = :employee_no,
                        first_name = :first_name,
                        last_name = :last_name,
                        email = :email,
                        phone = :phone,
                        status = :status';

            if (isset($input['password_hash']) && is_string($input['password_hash']) && $input['password_hash'] !== '') {
                $sql .= ', password_hash = :password_hash';
            }

            $sql .= ' WHERE id = :id';

            $statement = $this->db->prepare($sql);
            $statement->bindValue(':id', $id, PDO::PARAM_INT);
            $statement->bindValue(':role_id', $driverRoleId, PDO::PARAM_INT);
            $statement->bindValue(':employee_no', $input['employee_no']);
            $statement->bindValue(':first_name', $input['first_name']);
            $statement->bindValue(':last_name', $input['last_name']);
            $statement->bindValue(':email', $input['email']);
            $statement->bindValue(':phone', $input['phone']);
            $statement->bindValue(':status', $input['status']);

            if (isset($input['password_hash']) && is_string($input['password_hash']) && $input['password_hash'] !== '') {
                $statement->bindValue(':password_hash', $input['password_hash']);
            }

            $statement->execute();

            $profileStatement = $this->db->prepare(
                'UPDATE driver_profiles
                 SET dl_id_number = :dl_id_number,
                     license_expiry = :license_expiry,
                     assignment_type = :assignment_type
                 WHERE user_id = :user_id'
            );
            $profileStatement->bindValue(':user_id', $id, PDO::PARAM_INT);
            $profileStatement->bindValue(':dl_id_number', $input['dl_id_number']);
            $profileStatement->bindValue(':license_expiry', $input['license_expiry']);
            $profileStatement->bindValue(':assignment_type', $input['assignment_type']);
            $profileStatement->execute();

            $this->db->commit();
        } catch (\Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
    }

    public function delete(int $id): void
    {
        $statement = $this->db->prepare(
            "DELETE u FROM users u
             INNER JOIN roles r ON r.id = u.role_id AND r.name = 'driver'
             WHERE u.id = :id"
        );
        $statement->bindValue(':id', $id, PDO::PARAM_INT);
        $statement->execute();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function options(): array
    {
        $statement = $this->db->prepare(
            "SELECT u.id, CONCAT(u.first_name, ' ', u.last_name) AS name, COALESCE(dp.assignment_type, 'ambulance') AS assignment_type
             FROM users u
             INNER JOIN roles r ON r.id = u.role_id
             LEFT JOIN driver_profiles dp ON dp.user_id = u.id
             WHERE r.name = 'driver' AND u.status = 'active'
             ORDER BY u.first_name ASC, u.last_name ASC"
        );
        $statement->execute();

        return $statement->fetchAll();
    }

    public function isDriver(int $userId): bool
    {
        $statement = $this->db->prepare(
            "SELECT COUNT(*)
             FROM users u
             INNER JOIN roles r ON r.id = u.role_id
             WHERE u.id = :id AND r.name = 'driver'"
        );
        $statement->bindValue(':id', $userId, PDO::PARAM_INT);
        $statement->execute();

        return (int) $statement->fetchColumn() > 0;
    }

    /**
     * @return array<int, int>
     */
    public function activeDriverIds(): array
    {
        $statement = $this->db->prepare(
            "SELECT u.id
             FROM users u
             INNER JOIN roles r ON r.id = u.role_id
             WHERE r.name = 'driver' AND u.status = 'active'
             ORDER BY u.id ASC"
        );
        $statement->execute();

        return array_map(static fn(array $row): int => (int) $row['id'], $statement->fetchAll());
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function activeDriversForScheduling(): array
    {
        $statement = $this->db->prepare(
            "SELECT u.id,
                    CONCAT(u.first_name, ' ', u.last_name) AS name,
                    COALESCE(dp.assignment_type, 'ambulance') AS assignment_type
             FROM users u
             INNER JOIN roles r ON r.id = u.role_id
             LEFT JOIN driver_profiles dp ON dp.user_id = u.id
             WHERE r.name = 'driver' AND u.status = 'active'
             ORDER BY u.id ASC"
        );
        $statement->execute();

        return $statement->fetchAll();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getProfileWithAnalytics(int $driverId): ?array
    {
        $driver = $this->find($driverId);

        if (!$driver) {
            return null;
        }

        $now = new \DateTimeImmutable('today');
        $thisMonthStart = $now->modify('first day of this month')->format('Y-m-d');
        $thisMonthEnd = $now->modify('last day of this month')->format('Y-m-d');
        $lastMonthStart = $now->modify('first day of last month')->format('Y-m-d');
        $lastMonthEnd = $now->modify('last day of last month')->format('Y-m-d');
        $since12Months = $now->modify('-11 months')->modify('first day of this month')->format('Y-m-d');

        // License expiry calculation
        $licenseExpiry = (string) ($driver['license_expiry'] ?? '');
        $daysToExpiry = null;
        $licenseStatus = 'unknown';

        if ($licenseExpiry !== '') {
            try {
                $expDate = new \DateTimeImmutable($licenseExpiry);
                $diff = (int) $now->diff($expDate)->format('%r%a');
                $daysToExpiry = $diff;

                if ($diff < 0) {
                    $licenseStatus = 'expired';
                } elseif ($diff <= 30) {
                    $licenseStatus = 'expiring_soon';
                } else {
                    $licenseStatus = 'valid';
                }
            } catch (\Exception) {
                $licenseStatus = 'unknown';
            }
        }

        // Aggregate core trip metrics
        $metricsStmt = $this->db->prepare(
            "SELECT
                COUNT(CASE WHEN r.status IN ('approved', 'active', 'completed') THEN 1 END) AS total_trips,
                COUNT(CASE WHEN r.status = 'completed' THEN 1 END) AS completed_trips,
                COUNT(CASE WHEN r.status = 'active' THEN 1 END) AS active_trips,
                COUNT(CASE WHEN r.status = 'approved' THEN 1 END) AS scheduled_trips,
                COUNT(CASE WHEN r.status = 'cancelled' THEN 1 END) AS cancelled_trips,
                COUNT(CASE WHEN r.status IN ('approved', 'active', 'completed')
                            AND DATE(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at)) BETWEEN :this_month_start AND :this_month_end THEN 1 END) AS trips_this_month,
                COUNT(CASE WHEN r.status IN ('approved', 'active', 'completed')
                            AND DATE(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at)) BETWEEN :last_month_start AND :last_month_end THEN 1 END) AS trips_last_month,
                COALESCE(SUM(CASE WHEN r.status = 'completed' THEN tl.distance_km ELSE 0 END), 0) AS total_distance_km,
                COALESCE(SUM(CASE WHEN r.status = 'completed' THEN tl.fuel_used_liters ELSE 0 END), 0) AS total_fuel_liters,
                COUNT(CASE WHEN tl.incident_report IS NOT NULL AND TRIM(tl.incident_report) != '' THEN 1 END) AS total_incidents
             FROM reservations r
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             WHERE COALESCE(tl.driver_id, r.assigned_driver_id) = :driver_id"
        );
        $metricsStmt->execute([
            ':driver_id' => $driverId,
            ':this_month_start' => $thisMonthStart,
            ':this_month_end' => $thisMonthEnd,
            ':last_month_start' => $lastMonthStart,
            ':last_month_end' => $lastMonthEnd,
        ]);
        $metricsRow = $metricsStmt->fetch() ?: [];

        $totalTrips = (int) ($metricsRow['total_trips'] ?? 0);
        $completedTrips = (int) ($metricsRow['completed_trips'] ?? 0);
        $activeTrips = (int) ($metricsRow['active_trips'] ?? 0);
        $scheduledTrips = (int) ($metricsRow['scheduled_trips'] ?? 0);
        $cancelledTrips = (int) ($metricsRow['cancelled_trips'] ?? 0);
        $tripsThisMonth = (int) ($metricsRow['trips_this_month'] ?? 0);
        $tripsLastMonth = (int) ($metricsRow['trips_last_month'] ?? 0);
        $totalDistanceKm = (float) ($metricsRow['total_distance_km'] ?? 0);
        $totalFuelLiters = (float) ($metricsRow['total_fuel_liters'] ?? 0);
        $totalIncidents = (int) ($metricsRow['total_incidents'] ?? 0);

        $avgDistanceKm = $completedTrips > 0 ? round($totalDistanceKm / $completedTrips, 2) : 0.0;
        $fuelEfficiency = ($totalFuelLiters > 0 && $totalDistanceKm > 0) ? round($totalDistanceKm / $totalFuelLiters, 2) : null;
        $completionRate = ($completedTrips + $cancelledTrips) > 0
            ? round(($completedTrips / ($completedTrips + $cancelledTrips)) * 100, 1)
            : 100.0;

        // Total hours calculated from actual check_out / check_in or actual_start / actual_end
        $hoursStmt = $this->db->prepare(
            "SELECT
                COALESCE(SUM(
                    TIMESTAMPDIFF(MINUTE,
                        COALESCE(tl.check_out_at, r.actual_start_at),
                        COALESCE(tl.check_in_at, r.actual_end_at)
                    )
                ), 0) AS total_minutes
             FROM reservations r
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             WHERE COALESCE(tl.driver_id, r.assigned_driver_id) = :driver_id
               AND r.status = 'completed'
               AND (
                   (tl.check_out_at IS NOT NULL AND tl.check_in_at IS NOT NULL AND tl.check_in_at > tl.check_out_at)
                   OR
                   (r.actual_start_at IS NOT NULL AND r.actual_end_at IS NOT NULL AND r.actual_end_at > r.actual_start_at)
               )"
        );
        $hoursStmt->execute([':driver_id' => $driverId]);
        $totalMinutes = (int) ($hoursStmt->fetchColumn() ?: 0);
        $totalTravelHours = round($totalMinutes / 60, 1);

        // Monthly Travel Trends (Last 12 calendar months)
        $monthlyStmt = $this->db->prepare(
            "SELECT
                DATE_FORMAT(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at), '%Y-%m') AS month_key,
                COUNT(*) AS trip_count,
                COUNT(CASE WHEN r.status = 'completed' THEN 1 END) AS completed_count,
                COUNT(CASE WHEN r.status = 'approved' THEN 1 END) AS scheduled_count,
                COUNT(CASE WHEN r.status = 'active' THEN 1 END) AS active_count,
                COALESCE(SUM(tl.distance_km), 0) AS distance_km,
                COALESCE(SUM(tl.fuel_used_liters), 0) AS fuel_liters
             FROM reservations r
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             WHERE COALESCE(tl.driver_id, r.assigned_driver_id) = :driver_id
               AND r.status IN ('approved', 'active', 'completed')
               AND DATE(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at)) >= :since_date
             GROUP BY month_key
             ORDER BY month_key ASC"
        );
        $monthlyStmt->execute([
            ':driver_id' => $driverId,
            ':since_date' => $since12Months,
        ]);
        $monthlyRaw = $monthlyStmt->fetchAll();
        $monthlyMap = [];

        foreach ($monthlyRaw as $row) {
            $monthlyMap[(string) $row['month_key']] = [
                'trip_count' => (int) $row['trip_count'],
                'completed_count' => (int) $row['completed_count'],
                'scheduled_count' => (int) $row['scheduled_count'],
                'active_count' => (int) $row['active_count'],
                'distance_km' => round((float) $row['distance_km'], 2),
                'fuel_liters' => round((float) $row['fuel_liters'], 2),
            ];
        }

        // Fill complete continuous 12-month series
        $monthlyTrends = [];
        $cursorMonth = $now->modify('-11 months');

        for ($i = 0; $i < 12; $i++) {
            $mKey = $cursorMonth->format('Y-m');
            $mLabel = $cursorMonth->format('M Y');
            $data = $monthlyMap[$mKey] ?? [
                'trip_count' => 0,
                'completed_count' => 0,
                'scheduled_count' => 0,
                'active_count' => 0,
                'distance_km' => 0.0,
                'fuel_liters' => 0.0,
            ];

            $monthlyTrends[] = [
                'month_key' => $mKey,
                'month_label' => $mLabel,
                'trip_count' => $data['trip_count'],
                'completed_count' => $data['completed_count'],
                'scheduled_count' => $data['scheduled_count'],
                'active_count' => $data['active_count'],
                'distance_km' => $data['distance_km'],
                'fuel_liters' => $data['fuel_liters'],
            ];

            $cursorMonth = $cursorMonth->modify('+1 month');
        }

        // Vehicle Usage Breakdown & Most Driven Vehicle
        $vehicleStmt = $this->db->prepare(
            "SELECT
                v.id AS vehicle_id,
                v.vehicle_code,
                v.plate_no,
                CONCAT(v.make, ' ', v.model) AS vehicle_name,
                v.service_type,
                COUNT(*) AS trip_count,
                COUNT(CASE WHEN r.status = 'completed' THEN 1 END) AS completed_count,
                COUNT(CASE WHEN r.status = 'approved' THEN 1 END) AS scheduled_count,
                COALESCE(SUM(tl.distance_km), 0) AS total_distance_km,
                MAX(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at)) AS last_driven_at
             FROM reservations r
             INNER JOIN vehicles v ON v.id = r.vehicle_id
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             WHERE COALESCE(tl.driver_id, r.assigned_driver_id) = :driver_id
               AND r.status IN ('approved', 'active', 'completed')
             GROUP BY v.id, v.vehicle_code, v.plate_no, v.make, v.model, v.service_type
             ORDER BY trip_count DESC, total_distance_km DESC"
        );
        $vehicleStmt->execute([':driver_id' => $driverId]);
        $vehicleRows = $vehicleStmt->fetchAll();

        $vehicleBreakdown = [];
        $mostDrivenVehicle = null;

        foreach ($vehicleRows as $vRow) {
            $vTripCount = (int) $vRow['trip_count'];
            $pct = $totalTrips > 0 ? round(($vTripCount / $totalTrips) * 100, 1) : 0.0;
            $item = [
                'vehicle_id' => (int) $vRow['vehicle_id'],
                'vehicle_code' => (string) $vRow['vehicle_code'],
                'plate_no' => (string) $vRow['plate_no'],
                'vehicle_name' => (string) $vRow['vehicle_name'],
                'service_type' => (string) $vRow['service_type'],
                'trip_count' => $vTripCount,
                'completed_count' => (int) $vRow['completed_count'],
                'scheduled_count' => (int) $vRow['scheduled_count'],
                'total_distance_km' => round((float) $vRow['total_distance_km'], 2),
                'percentage' => $pct,
                'last_driven_at' => $vRow['last_driven_at'] ? (string) $vRow['last_driven_at'] : null,
            ];

            if ($mostDrivenVehicle === null) {
                $mostDrivenVehicle = $item;
            }

            $vehicleBreakdown[] = $item;
        }

        // Detailed Trip Activities / History (Recent 100)
        $historyStmt = $this->db->prepare(
            "SELECT
                r.id AS reservation_id,
                tl.id AS trip_log_id,
                r.reservation_no,
                r.purpose,
                r.destination,
                r.vehicle_id,
                v.vehicle_code,
                v.plate_no,
                CONCAT(v.make, ' ', v.model) AS vehicle_name,
                v.service_type,
                CONCAT(req.first_name, ' ', req.last_name) AS requester_name,
                pl.name AS pickup_location_name,
                r.start_at AS scheduled_start_at,
                r.end_at AS scheduled_end_at,
                r.actual_start_at,
                r.actual_end_at,
                tl.check_out_at,
                tl.check_in_at,
                tl.start_odometer_km,
                tl.end_odometer_km,
                tl.distance_km,
                tl.fuel_used_liters,
                tl.incident_report,
                r.status,
                r.created_at
             FROM reservations r
             INNER JOIN vehicles v ON v.id = r.vehicle_id
             INNER JOIN users req ON req.id = r.requester_id
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             LEFT JOIN locations pl ON pl.id = r.pickup_location_id
             WHERE COALESCE(tl.driver_id, r.assigned_driver_id) = :driver_id
             ORDER BY COALESCE(tl.check_out_at, r.actual_start_at, r.start_at) DESC, r.id DESC
             LIMIT 100"
        );
        $historyStmt->execute([':driver_id' => $driverId]);
        $tripHistory = $historyStmt->fetchAll();

        // Upcoming Assigned Trips
        $upcomingStmt = $this->db->prepare(
            "SELECT
                r.id AS reservation_id,
                r.reservation_no,
                r.purpose,
                r.destination,
                r.vehicle_id,
                v.vehicle_code,
                v.plate_no,
                CONCAT(v.make, ' ', v.model) AS vehicle_name,
                CONCAT(req.first_name, ' ', req.last_name) AS requester_name,
                pl.name AS pickup_location_name,
                r.start_at,
                r.end_at,
                r.passengers,
                r.priority,
                r.status
             FROM reservations r
             INNER JOIN vehicles v ON v.id = r.vehicle_id
             INNER JOIN users req ON req.id = r.requester_id
             LEFT JOIN locations pl ON pl.id = r.pickup_location_id
             WHERE r.assigned_driver_id = :driver_id
               AND r.status IN ('approved', 'active')
             ORDER BY r.start_at ASC"
        );
        $upcomingStmt->execute([':driver_id' => $driverId]);
        $upcomingTrips = $upcomingStmt->fetchAll();

        // Work Schedules / Shifts (past 30 days and next 30 days)
        $scheduleStmt = $this->db->prepare(
            "SELECT
                id,
                work_date,
                start_time,
                end_time,
                shift_code,
                shift_type,
                status,
                notes
             FROM driver_work_schedules
             WHERE driver_id = :driver_id
               AND work_date BETWEEN DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY) AND DATE_ADD(CURRENT_DATE(), INTERVAL 30 DAY)
             ORDER BY work_date DESC"
        );
        $scheduleStmt->execute([':driver_id' => $driverId]);
        $recentShifts = $scheduleStmt->fetchAll();

        return [
            'driver' => [
                'id' => (int) $driver['id'],
                'employee_no' => $driver['employee_no'],
                'first_name' => (string) $driver['first_name'],
                'last_name' => (string) $driver['last_name'],
                'full_name' => trim($driver['first_name'] . ' ' . $driver['last_name']),
                'email' => (string) $driver['email'],
                'phone' => $driver['phone'],
                'status' => (string) $driver['status'],
                'dl_id_number' => $driver['dl_id_number'],
                'license_expiry' => $driver['license_expiry'],
                'assignment_type' => $driver['assignment_type'] ?? 'ambulance',
                'license_status' => $licenseStatus,
                'days_to_license_expiry' => $daysToExpiry,
                'created_at' => (string) $driver['created_at'],
            ],
            'metrics' => [
                'total_trips' => $totalTrips,
                'completed_trips' => $completedTrips,
                'active_trips' => $activeTrips,
                'scheduled_trips' => $scheduledTrips,
                'cancelled_trips' => $cancelledTrips,
                'trips_this_month' => $tripsThisMonth,
                'trips_last_month' => $tripsLastMonth,
                'total_distance_km' => $totalDistanceKm,
                'total_fuel_liters' => $totalFuelLiters,
                'average_distance_km' => $avgDistanceKm,
                'fuel_efficiency_kml' => $fuelEfficiency,
                'total_travel_hours' => $totalTravelHours,
                'total_incidents' => $totalIncidents,
                'completion_rate' => $completionRate,
            ],
            'monthly_trips' => $monthlyTrends,
            'most_driven_vehicle' => $mostDrivenVehicle,
            'vehicle_breakdown' => $vehicleBreakdown,
            'trip_history' => $tripHistory,
            'upcoming_trips' => $upcomingTrips,
            'recent_shifts' => $recentShifts,
        ];
    }

    private function getDriverRoleId(): int
    {
        $statement = $this->db->prepare("SELECT id FROM roles WHERE name = 'driver' LIMIT 1");
        $statement->execute();
        $id = $statement->fetchColumn();

        if (!$id) {
            throw new RuntimeException('Driver role not found.');
        }

        return (int) $id;
    }
}
