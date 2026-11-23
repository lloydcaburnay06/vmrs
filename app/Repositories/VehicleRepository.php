<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Models\Vehicle;
use PDO;

class VehicleRepository extends BaseRepository
{
    protected function table(): string
    {
        return 'vehicles';
    }

    /**
     * @return Vehicle[]
     */
    public function all(): array
    {
        return array_map(static fn(array $row): Vehicle => Vehicle::fromArray($row), $this->findAllRaw());
    }

    public function find(int $id): ?Vehicle
    {
        $row = $this->findByIdRaw($id);

        return $row ? Vehicle::fromArray($row) : null;
    }

    public function exists(int $id): bool
    {
        $statement = $this->db->prepare('SELECT 1 FROM vehicles WHERE id = :id LIMIT 1');
        $statement->bindValue(':id', $id, PDO::PARAM_INT);
        $statement->execute();

        return (bool) $statement->fetchColumn();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function allForAdmin(): array
    {
        $sql = "SELECT v.id, v.vehicle_code, v.plate_no, v.vin, v.type_id, vt.name AS type_name,
                       v.service_type, v.current_location_id, l.name AS location_name, v.make, v.model, v.year, v.color,
                       v.transmission, v.fuel_type, v.seats, v.payload_kg, v.odometer_km, v.status,
                       v.registration_expiry, v.insurance_expiry, v.notes, v.created_at, v.updated_at
                FROM vehicles v
                INNER JOIN vehicle_types vt ON vt.id = v.type_id
                LEFT JOIN locations l ON l.id = v.current_location_id
                ORDER BY v.id DESC";

        return $this->db->query($sql)->fetchAll();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function availableForWindow(string $startAt, string $endAt, ?int $excludeReservationId = null): array
    {
        $sql = "SELECT v.id, v.vehicle_code, v.plate_no, v.vin, v.type_id, vt.name AS type_name,
                       v.service_type, v.current_location_id, l.name AS location_name, v.make, v.model, v.year, v.color,
                       v.transmission, v.fuel_type, v.seats, v.payload_kg, v.odometer_km, v.status,
                       v.registration_expiry, v.insurance_expiry, v.notes, v.created_at, v.updated_at
                FROM vehicles v
                INNER JOIN vehicle_types vt ON vt.id = v.type_id
                LEFT JOIN locations l ON l.id = v.current_location_id
                WHERE v.status NOT IN ('maintenance', 'inactive')
                  AND NOT EXISTS (
                      SELECT 1
                      FROM reservations r
                      WHERE r.vehicle_id = v.id
                        AND r.status IN ('approved', 'active')
                        AND :start_at < r.end_at
                        AND :end_at > r.start_at";

        if ($excludeReservationId !== null) {
            $sql .= ' AND r.id <> :exclude_reservation_id';
        }

        $sql .= "
                  )
                ORDER BY FIELD(v.service_type, 'ambulance', 'administrative'), v.vehicle_code ASC, v.make ASC, v.model ASC";

        $statement = $this->db->prepare($sql);
        $statement->bindValue(':start_at', $startAt);
        $statement->bindValue(':end_at', $endAt);

        if ($excludeReservationId !== null) {
            $statement->bindValue(':exclude_reservation_id', $excludeReservationId, PDO::PARAM_INT);
        }

        $statement->execute();

        return $statement->fetchAll();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findForAdmin(int $id): ?array
    {
        $sql = "SELECT v.id, v.vehicle_code, v.plate_no, v.vin, v.type_id, vt.name AS type_name,
                       v.service_type, v.current_location_id, l.name AS location_name, v.make, v.model, v.year, v.color,
                       v.transmission, v.fuel_type, v.seats, v.payload_kg, v.odometer_km, v.status,
                       v.registration_expiry, v.insurance_expiry, v.notes, v.created_at, v.updated_at
                FROM vehicles v
                INNER JOIN vehicle_types vt ON vt.id = v.type_id
                LEFT JOIN locations l ON l.id = v.current_location_id
                WHERE v.id = :id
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
        $sql = "INSERT INTO vehicles (
                    vehicle_code, plate_no, vin, type_id, service_type, current_location_id, make, model, year, color,
                    transmission, fuel_type, seats, payload_kg, odometer_km, status, registration_expiry,
                    insurance_expiry, notes
                ) VALUES (
                    :vehicle_code, :plate_no, :vin, :type_id, :service_type, :current_location_id, :make, :model, :year, :color,
                    :transmission, :fuel_type, :seats, :payload_kg, :odometer_km, :status, :registration_expiry,
                    :insurance_expiry, :notes
                )";

        $statement = $this->db->prepare($sql);
        $this->bindVehiclePayload($statement, $input);
        $statement->execute();

        return (int) $this->db->lastInsertId();
    }

    /**
     * @param array<string, mixed> $input
     */
    public function updateById(int $id, array $input): bool
    {
        $sql = "UPDATE vehicles
                SET vehicle_code = :vehicle_code,
                    plate_no = :plate_no,
                    vin = :vin,
                    type_id = :type_id,
                    service_type = :service_type,
                    current_location_id = :current_location_id,
                    make = :make,
                    model = :model,
                    year = :year,
                    color = :color,
                    transmission = :transmission,
                    fuel_type = :fuel_type,
                    seats = :seats,
                    payload_kg = :payload_kg,
                    odometer_km = :odometer_km,
                    status = :status,
                    registration_expiry = :registration_expiry,
                    insurance_expiry = :insurance_expiry,
                    notes = :notes
                WHERE id = :id";

        $statement = $this->db->prepare($sql);
        $this->bindVehiclePayload($statement, $input);
        $statement->bindValue(':id', $id, PDO::PARAM_INT);

        return $statement->execute();
    }

    public function findByCode(string $code): ?array
    {
        $sql = "SELECT v.id, v.vehicle_code, v.plate_no, v.vin, v.type_id, vt.name AS type_name,
                       v.service_type, v.current_location_id, l.name AS location_name, v.make, v.model, v.year, v.color,
                       v.transmission, v.fuel_type, v.seats, v.payload_kg, v.odometer_km, v.status,
                       v.registration_expiry, v.insurance_expiry, v.notes, v.created_at, v.updated_at
                FROM vehicles v
                INNER JOIN vehicle_types vt ON vt.id = v.type_id
                LEFT JOIN locations l ON l.id = v.current_location_id
                WHERE v.vehicle_code = :code
                LIMIT 1";

        $statement = $this->db->prepare($sql);
        $statement->bindValue(':code', $code);
        $statement->execute();
        $row = $statement->fetch();

        return is_array($row) ? $row : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function options(): array
    {
        $sql = "SELECT v.id, v.vehicle_code, v.plate_no, CONCAT(v.make, ' ', v.model) AS vehicle_name,
                       v.service_type, v.status, v.odometer_km
                FROM vehicles v
                ORDER BY FIELD(v.status, 'available', 'in_use', 'reserved', 'maintenance', 'inactive'),
                         v.vehicle_code ASC";

        return $this->db->query($sql)->fetchAll();
    }

    /**
     * @return array<string, mixed>|null
     */
    public function getProfileWithAnalytics(int $vehicleId): ?array
    {
        $vehicle = $this->findForAdmin($vehicleId);

        if (!$vehicle) {
            return null;
        }

        $now = new \DateTimeImmutable('today');
        $thisMonthStart = $now->modify('first day of this month')->format('Y-m-d');
        $thisMonthEnd = $now->modify('last day of this month')->format('Y-m-d');
        $lastMonthStart = $now->modify('first day of last month')->format('Y-m-d');
        $lastMonthEnd = $now->modify('last day of last month')->format('Y-m-d');
        $since12Months = $now->modify('-11 months')->modify('first day of this month')->format('Y-m-d');

        // Document expiration calculations
        $regExpiry = (string) ($vehicle['registration_expiry'] ?? '');
        $daysToRegistration = null;
        $registrationStatus = 'unknown';
        if ($regExpiry !== '') {
            try {
                $exp = new \DateTimeImmutable($regExpiry);
                $diff = (int) $now->diff($exp)->format('%r%a');
                $daysToRegistration = $diff;
                $registrationStatus = $diff < 0 ? 'expired' : ($diff <= 30 ? 'expiring_soon' : 'valid');
            } catch (\Exception) {
            }
        }

        $insExpiry = (string) ($vehicle['insurance_expiry'] ?? '');
        $daysToInsurance = null;
        $insuranceStatus = 'unknown';
        if ($insExpiry !== '') {
            try {
                $exp = new \DateTimeImmutable($insExpiry);
                $diff = (int) $now->diff($exp)->format('%r%a');
                $daysToInsurance = $diff;
                $insuranceStatus = $diff < 0 ? 'expired' : ($diff <= 30 ? 'expiring_soon' : 'valid');
            } catch (\Exception) {
            }
        }

        // Trip metrics
        $tripStmt = $this->db->prepare(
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
                COALESCE(SUM(CASE WHEN r.status = 'completed' THEN tl.fuel_used_liters ELSE 0 END), 0) AS trip_fuel_used_liters,
                COUNT(CASE WHEN tl.incident_report IS NOT NULL AND TRIM(tl.incident_report) != '' THEN 1 END) AS total_incidents
             FROM reservations r
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             WHERE r.vehicle_id = :vehicle_id"
        );
        $tripStmt->execute([
            ':vehicle_id' => $vehicleId,
            ':this_month_start' => $thisMonthStart,
            ':this_month_end' => $thisMonthEnd,
            ':last_month_start' => $lastMonthStart,
            ':last_month_end' => $lastMonthEnd,
        ]);
        $tripRow = $tripStmt->fetch() ?: [];

        $totalTrips = (int) ($tripRow['total_trips'] ?? 0);
        $completedTrips = (int) ($tripRow['completed_trips'] ?? 0);
        $activeTrips = (int) ($tripRow['active_trips'] ?? 0);
        $scheduledTrips = (int) ($tripRow['scheduled_trips'] ?? 0);
        $cancelledTrips = (int) ($tripRow['cancelled_trips'] ?? 0);
        $tripsThisMonth = (int) ($tripRow['trips_this_month'] ?? 0);
        $tripsLastMonth = (int) ($tripRow['trips_last_month'] ?? 0);
        $totalDistanceKm = (float) ($tripRow['total_distance_km'] ?? 0);
        $tripFuelLiters = (float) ($tripRow['trip_fuel_used_liters'] ?? 0);
        $totalIncidents = (int) ($tripRow['total_incidents'] ?? 0);

        $avgDistanceKm = $completedTrips > 0 ? round($totalDistanceKm / $completedTrips, 2) : 0.0;
        $completionRate = ($completedTrips + $cancelledTrips) > 0
            ? round(($completedTrips / ($completedTrips + $cancelledTrips)) * 100, 1)
            : 100.0;

        // Total hours calculated from actual check_out / check_in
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
             WHERE r.vehicle_id = :vehicle_id
               AND r.status = 'completed'
               AND (
                   (tl.check_out_at IS NOT NULL AND tl.check_in_at IS NOT NULL AND tl.check_in_at > tl.check_out_at)
                   OR
                   (r.actual_start_at IS NOT NULL AND r.actual_end_at IS NOT NULL AND r.actual_end_at > r.actual_start_at)
               )"
        );
        $hoursStmt->execute([':vehicle_id' => $vehicleId]);
        $totalMinutes = (int) ($hoursStmt->fetchColumn() ?: 0);
        $totalTravelHours = round($totalMinutes / 60, 1);

        // Fuel logs metrics
        $fuelStmt = $this->db->prepare(
            "SELECT
                COUNT(*) AS fuel_entries,
                COALESCE(SUM(liters), 0) AS total_fuel_liters,
                COALESCE(SUM(total_cost), 0) AS total_fuel_cost
             FROM fuel_logs
             WHERE vehicle_id = :vehicle_id"
        );
        $fuelStmt->execute([':vehicle_id' => $vehicleId]);
        $fuelRow = $fuelStmt->fetch() ?: [];

        $fuelEntries = (int) ($fuelRow['fuel_entries'] ?? 0);
        $totalFuelLiters = (float) ($fuelRow['total_fuel_liters'] ?? 0);
        $totalFuelCost = (float) ($fuelRow['total_fuel_cost'] ?? 0);
        $effectiveFuelLiters = $totalFuelLiters > 0 ? $totalFuelLiters : $tripFuelLiters;
        $fuelEfficiency = ($effectiveFuelLiters > 0 && $totalDistanceKm > 0)
            ? round($totalDistanceKm / $effectiveFuelLiters, 2)
            : null;

        // Maintenance metrics
        $maintStmt = $this->db->prepare(
            "SELECT
                COUNT(*) AS total_maint,
                COUNT(CASE WHEN maintenance_type = 'preventive' THEN 1 END) AS preventive_count,
                COUNT(CASE WHEN maintenance_type = 'corrective' THEN 1 END) AS corrective_count,
                COUNT(CASE WHEN maintenance_type = 'emergency' THEN 1 END) AS emergency_count,
                COUNT(CASE WHEN maintenance_type = 'inspection' THEN 1 END) AS inspection_count,
                COALESCE(SUM(cost), 0) AS total_maint_cost
             FROM maintenance_records
             WHERE vehicle_id = :vehicle_id
               AND status != 'cancelled'"
        );
        $maintStmt->execute([':vehicle_id' => $vehicleId]);
        $maintRow = $maintStmt->fetch() ?: [];

        $totalMaintRecords = (int) ($maintRow['total_maint'] ?? 0);
        $preventiveCount = (int) ($maintRow['preventive_count'] ?? 0);
        $correctiveCount = (int) ($maintRow['corrective_count'] ?? 0);
        $emergencyCount = (int) ($maintRow['emergency_count'] ?? 0);
        $inspectionCount = (int) ($maintRow['inspection_count'] ?? 0);
        $totalMaintCost = (float) ($maintRow['total_maint_cost'] ?? 0);

        // Next Preventive Maintenance Status
        $nextPmStmt = $this->db->prepare(
            "SELECT id, service_date, next_service_date, next_service_odometer_km, status, description, vendor
             FROM maintenance_records
             WHERE vehicle_id = :vehicle_id
               AND maintenance_type = 'preventive'
               AND status != 'cancelled'
               AND (next_service_date IS NOT NULL OR next_service_odometer_km IS NOT NULL)
             ORDER BY service_date DESC, id DESC
             LIMIT 1"
        );
        $nextPmStmt->execute([':vehicle_id' => $vehicleId]);
        $latestPm = $nextPmStmt->fetch() ?: null;

        $nextPmData = null;
        if ($latestPm) {
            $currentOdo = (float) $vehicle['odometer_km'];
            $nsDate = $latestPm['next_service_date'] !== null ? (string) $latestPm['next_service_date'] : null;
            $nsOdo = $latestPm['next_service_odometer_km'] !== null ? (float) $latestPm['next_service_odometer_km'] : null;

            $pmDaysRemaining = null;
            if ($nsDate !== null) {
                try {
                    $pmTarget = new \DateTimeImmutable($nsDate);
                    $pmDaysRemaining = (int) $now->diff($pmTarget)->format('%r%a');
                } catch (\Exception) {
                }
            }

            $pmKmRemaining = $nsOdo !== null ? (int) round($nsOdo - $currentOdo) : null;

            $dateDue = $pmDaysRemaining !== null && $pmDaysRemaining <= 30;
            $odoDue = $pmKmRemaining !== null && $pmKmRemaining <= 500;

            $dueReason = 'none';
            if ($dateDue && $odoDue) {
                $dueReason = 'both';
            } elseif ($odoDue) {
                $dueReason = 'odometer';
            } elseif ($dateDue) {
                $dueReason = 'date';
            }

            $isOverdue = ($pmDaysRemaining !== null && $pmDaysRemaining < 0) || ($pmKmRemaining !== null && $pmKmRemaining <= 0);
            $isDueSoon = $dateDue || $odoDue;

            $nextPmData = [
                'id' => (int) $latestPm['id'],
                'last_service_date' => (string) $latestPm['service_date'],
                'next_service_date' => $nsDate,
                'next_service_odometer_km' => $nsOdo,
                'days_remaining' => $pmDaysRemaining,
                'km_remaining' => $pmKmRemaining,
                'due_reason' => $dueReason,
                'is_overdue' => $isOverdue,
                'is_due_soon' => $isDueSoon,
                'status' => (string) $latestPm['status'],
                'description' => (string) $latestPm['description'],
                'vendor' => $latestPm['vendor'] !== null ? (string) $latestPm['vendor'] : null,
            ];
        }

        // Monthly trends (12 calendar months)
        $mTrendsStmt = $this->db->prepare(
            "SELECT
                DATE_FORMAT(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at), '%Y-%m') AS month_key,
                COUNT(*) AS trip_count,
                COUNT(CASE WHEN r.status = 'completed' THEN 1 END) AS completed_count,
                COALESCE(SUM(tl.distance_km), 0) AS distance_km
             FROM reservations r
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             WHERE r.vehicle_id = :vehicle_id
               AND r.status IN ('approved', 'active', 'completed')
               AND DATE(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at)) >= :since_date
             GROUP BY month_key
             ORDER BY month_key ASC"
        );
        $mTrendsStmt->execute([
            ':vehicle_id' => $vehicleId,
            ':since_date' => $since12Months,
        ]);
        $monthlyTripMap = [];
        foreach ($mTrendsStmt->fetchAll() as $row) {
            $monthlyTripMap[(string) $row['month_key']] = [
                'trip_count' => (int) $row['trip_count'],
                'completed_count' => (int) $row['completed_count'],
                'distance_km' => round((float) $row['distance_km'], 2),
            ];
        }

        // Monthly fuel logs
        $mFuelStmt = $this->db->prepare(
            "SELECT
                DATE_FORMAT(fueled_at, '%Y-%m') AS month_key,
                COALESCE(SUM(liters), 0) AS fuel_liters,
                COALESCE(SUM(total_cost), 0) AS fuel_cost
             FROM fuel_logs
             WHERE vehicle_id = :vehicle_id
               AND DATE(fueled_at) >= :since_date
             GROUP BY month_key"
        );
        $mFuelStmt->execute([
            ':vehicle_id' => $vehicleId,
            ':since_date' => $since12Months,
        ]);
        $monthlyFuelMap = [];
        foreach ($mFuelStmt->fetchAll() as $row) {
            $monthlyFuelMap[(string) $row['month_key']] = [
                'fuel_liters' => round((float) $row['fuel_liters'], 2),
                'fuel_cost' => round((float) $row['fuel_cost'], 2),
            ];
        }

        // Monthly maintenance costs
        $mMaintStmt = $this->db->prepare(
            "SELECT
                DATE_FORMAT(service_date, '%Y-%m') AS month_key,
                COALESCE(SUM(cost), 0) AS maint_cost
             FROM maintenance_records
             WHERE vehicle_id = :vehicle_id
               AND status != 'cancelled'
               AND service_date >= :since_date
             GROUP BY month_key"
        );
        $mMaintStmt->execute([
            ':vehicle_id' => $vehicleId,
            ':since_date' => $since12Months,
        ]);
        $monthlyMaintMap = [];
        foreach ($mMaintStmt->fetchAll() as $row) {
            $monthlyMaintMap[(string) $row['month_key']] = round((float) $row['maint_cost'], 2);
        }

        // Build continuous 12-month series
        $monthlyActivity = [];
        $cursorMonth = $now->modify('-11 months');
        for ($i = 0; $i < 12; $i++) {
            $mKey = $cursorMonth->format('Y-m');
            $mLabel = $cursorMonth->format('M Y');
            $tData = $monthlyTripMap[$mKey] ?? ['trip_count' => 0, 'completed_count' => 0, 'distance_km' => 0.0];
            $fData = $monthlyFuelMap[$mKey] ?? ['fuel_liters' => 0.0, 'fuel_cost' => 0.0];
            $mCost = $monthlyMaintMap[$mKey] ?? 0.0;

            $monthlyActivity[] = [
                'month_key' => $mKey,
                'month_label' => $mLabel,
                'trip_count' => $tData['trip_count'],
                'completed_count' => $tData['completed_count'],
                'distance_km' => $tData['distance_km'],
                'fuel_liters' => $fData['fuel_liters'],
                'fuel_cost' => $fData['fuel_cost'],
                'maint_cost' => $mCost,
            ];
            $cursorMonth = $cursorMonth->modify('+1 month');
        }

        // Driver Breakdown (Who drives this vehicle most?)
        $driverStmt = $this->db->prepare(
            "SELECT
                u.id AS driver_id,
                CONCAT(u.first_name, ' ', u.last_name) AS driver_name,
                u.employee_no,
                u.phone,
                COUNT(*) AS trip_count,
                COUNT(CASE WHEN r.status = 'completed' THEN 1 END) AS completed_count,
                COALESCE(SUM(tl.distance_km), 0) AS total_distance_km,
                MAX(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at)) AS last_driven_at
             FROM reservations r
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             INNER JOIN users u ON u.id = COALESCE(tl.driver_id, r.assigned_driver_id)
             WHERE r.vehicle_id = :vehicle_id
               AND r.status IN ('approved', 'active', 'completed')
             GROUP BY u.id, u.first_name, u.last_name, u.employee_no, u.phone
             ORDER BY trip_count DESC, total_distance_km DESC"
        );
        $driverStmt->execute([':vehicle_id' => $vehicleId]);
        $driverRows = $driverStmt->fetchAll();

        $driverBreakdown = [];
        $mostFrequentDriver = null;
        foreach ($driverRows as $dRow) {
            $dTripCount = (int) $dRow['trip_count'];
            $pct = $totalTrips > 0 ? round(($dTripCount / $totalTrips) * 100, 1) : 0.0;
            $item = [
                'driver_id' => (int) $dRow['driver_id'],
                'driver_name' => (string) $dRow['driver_name'],
                'employee_no' => $dRow['employee_no'] !== null ? (string) $dRow['employee_no'] : null,
                'phone' => $dRow['phone'] !== null ? (string) $dRow['phone'] : null,
                'trip_count' => $dTripCount,
                'completed_count' => (int) $dRow['completed_count'],
                'total_distance_km' => round((float) $dRow['total_distance_km'], 2),
                'percentage' => $pct,
                'last_driven_at' => $dRow['last_driven_at'] !== null ? (string) $dRow['last_driven_at'] : null,
            ];
            $driverBreakdown[] = $item;
            if ($mostFrequentDriver === null) {
                $mostFrequentDriver = $item;
            }
        }

        // Trip History (Latest 50 trips)
        $historyStmt = $this->db->prepare(
            "SELECT
                r.id AS reservation_id,
                r.reservation_no,
                CONCAT(req.first_name, ' ', req.last_name) AS requester_name,
                CONCAT(dr.first_name, ' ', dr.last_name) AS driver_name,
                r.purpose,
                r.destination,
                r.start_at,
                r.end_at,
                r.status,
                tl.check_out_at,
                tl.check_in_at,
                tl.distance_km,
                tl.fuel_used_liters,
                tl.incident_report
             FROM reservations r
             INNER JOIN users req ON req.id = r.requester_id
             LEFT JOIN trip_logs tl ON tl.reservation_id = r.id
             LEFT JOIN users dr ON dr.id = COALESCE(tl.driver_id, r.assigned_driver_id)
             WHERE r.vehicle_id = :vehicle_id
             ORDER BY r.created_at DESC
             LIMIT 50"
        );
        $historyStmt->execute([':vehicle_id' => $vehicleId]);
        $tripHistory = array_map(
            static fn(array $r): array => [
                'reservation_id' => (int) $r['reservation_id'],
                'reservation_no' => (string) $r['reservation_no'],
                'requester_name' => (string) $r['requester_name'],
                'driver_name' => $r['driver_name'] !== null ? (string) $r['driver_name'] : null,
                'purpose' => (string) $r['purpose'],
                'destination' => $r['destination'] !== null ? (string) $r['destination'] : null,
                'start_at' => (string) $r['start_at'],
                'end_at' => (string) $r['end_at'],
                'status' => (string) $r['status'],
                'check_out_at' => $r['check_out_at'] !== null ? (string) $r['check_out_at'] : null,
                'check_in_at' => $r['check_in_at'] !== null ? (string) $r['check_in_at'] : null,
                'distance_km' => $r['distance_km'] !== null ? (float) $r['distance_km'] : null,
                'fuel_used_liters' => $r['fuel_used_liters'] !== null ? (float) $r['fuel_used_liters'] : null,
                'incident_report' => $r['incident_report'] !== null ? (string) $r['incident_report'] : null,
            ],
            $historyStmt->fetchAll()
        );

        // Upcoming scheduled trips
        $upcomingStmt = $this->db->prepare(
            "SELECT
                r.id AS reservation_id,
                r.reservation_no,
                CONCAT(req.first_name, ' ', req.last_name) AS requester_name,
                CONCAT(dr.first_name, ' ', dr.last_name) AS driver_name,
                r.purpose,
                r.destination,
                r.start_at,
                r.end_at,
                r.status
             FROM reservations r
             INNER JOIN users req ON req.id = r.requester_id
             LEFT JOIN users dr ON dr.id = r.assigned_driver_id
             WHERE r.vehicle_id = :vehicle_id
               AND r.status = 'approved'
               AND r.start_at >= CURDATE()
             ORDER BY r.start_at ASC
             LIMIT 15"
        );
        $upcomingStmt->execute([':vehicle_id' => $vehicleId]);
        $upcomingTrips = $upcomingStmt->fetchAll();

        // Maintenance records history
        $mHistoryStmt = $this->db->prepare(
            "SELECT mr.id, mr.maintenance_type, mr.description, mr.vendor, mr.service_date,
                    mr.odometer_km, mr.cost, mr.next_service_date, mr.next_service_odometer_km, mr.status,
                    CONCAT(u.first_name, ' ', u.last_name) AS recorded_by_name
             FROM maintenance_records mr
             LEFT JOIN users u ON u.id = mr.recorded_by
             WHERE mr.vehicle_id = :vehicle_id
             ORDER BY mr.service_date DESC, mr.id DESC
             LIMIT 30"
        );
        $mHistoryStmt->execute([':vehicle_id' => $vehicleId]);
        $maintenanceHistory = $mHistoryStmt->fetchAll();

        // Fuel logs history
        $fHistoryStmt = $this->db->prepare(
            "SELECT fl.id, fl.fueled_at, fl.odometer_km, fl.liters, fl.unit_price, fl.total_cost,
                    fl.fuel_station, fl.notes,
                    CONCAT(u.first_name, ' ', u.last_name) AS recorded_by_name
             FROM fuel_logs fl
             LEFT JOIN users u ON u.id = fl.recorded_by
             WHERE fl.vehicle_id = :vehicle_id
             ORDER BY fl.fueled_at DESC, fl.id DESC
             LIMIT 30"
        );
        $fHistoryStmt->execute([':vehicle_id' => $vehicleId]);
        $fuelHistory = $fHistoryStmt->fetchAll();

        // Incidents log
        $incidents = [];
        foreach ($tripHistory as $t) {
            if (!empty($t['incident_report'])) {
                $incidents[] = $t;
            }
        }

        return [
            'vehicle' => array_merge($vehicle, [
                'days_to_registration' => $daysToRegistration,
                'registration_status' => $registrationStatus,
                'days_to_insurance' => $daysToInsurance,
                'insurance_status' => $insuranceStatus,
            ]),
            'metrics' => [
                'total_trips' => $totalTrips,
                'completed_trips' => $completedTrips,
                'active_trips' => $activeTrips,
                'scheduled_trips' => $scheduledTrips,
                'cancelled_trips' => $cancelledTrips,
                'trips_this_month' => $tripsThisMonth,
                'trips_last_month' => $tripsLastMonth,
                'completion_rate' => $completionRate,
                'total_distance_km' => $totalDistanceKm,
                'avg_distance_km' => $avgDistanceKm,
                'total_travel_hours' => $totalTravelHours,
                'fuel_entries' => $fuelEntries,
                'total_fuel_liters' => $totalFuelLiters,
                'total_fuel_cost' => $totalFuelCost,
                'fuel_efficiency_kml' => $fuelEfficiency,
                'total_maintenance_records' => $totalMaintRecords,
                'preventive_count' => $preventiveCount,
                'corrective_count' => $correctiveCount,
                'emergency_count' => $emergencyCount,
                'inspection_count' => $inspectionCount,
                'total_maintenance_cost' => $totalMaintCost,
                'total_incidents' => $totalIncidents,
            ],
            'next_preventive_maintenance' => $nextPmData,
            'monthly_activity' => $monthlyActivity,
            'driver_breakdown' => $driverBreakdown,
            'most_frequent_driver' => $mostFrequentDriver,
            'trip_history' => $tripHistory,
            'upcoming_trips' => $upcomingTrips,
            'maintenance_history' => $maintenanceHistory,
            'fuel_history' => $fuelHistory,
            'incidents' => $incidents,
        ];
    }

    public function deleteById(int $id): bool
    {
        $statement = $this->db->prepare('DELETE FROM vehicles WHERE id = :id');
        $statement->bindValue(':id', $id, PDO::PARAM_INT);

        return $statement->execute();
    }

    /**
     * @param array<string, mixed> $input
     */
    private function bindVehiclePayload(\PDOStatement $statement, array $input): void
    {
        $statement->bindValue(':vehicle_code', $input['vehicle_code']);
        $statement->bindValue(':plate_no', $input['plate_no']);
        $statement->bindValue(':vin', $input['vin']);
        $statement->bindValue(':type_id', (int) $input['type_id'], PDO::PARAM_INT);
        $statement->bindValue(':service_type', $input['service_type']);
        $statement->bindValue(':current_location_id', $input['current_location_id'], $input['current_location_id'] === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
        $statement->bindValue(':make', $input['make']);
        $statement->bindValue(':model', $input['model']);
        $statement->bindValue(':year', $input['year'], $input['year'] === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
        $statement->bindValue(':color', $input['color']);
        $statement->bindValue(':transmission', $input['transmission']);
        $statement->bindValue(':fuel_type', $input['fuel_type']);
        $statement->bindValue(':seats', $input['seats'], $input['seats'] === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
        $statement->bindValue(':payload_kg', $input['payload_kg']);
        $statement->bindValue(':odometer_km', $input['odometer_km']);
        $statement->bindValue(':status', $input['status']);
        $statement->bindValue(':registration_expiry', $input['registration_expiry']);
        $statement->bindValue(':insurance_expiry', $input['insurance_expiry']);
        $statement->bindValue(':notes', $input['notes']);
    }
}
