<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Models\TripLog;
use PDO;
use Throwable;

class TripLogRepository extends BaseRepository
{
    protected function table(): string
    {
        return 'trip_logs';
    }

    /**
     * @return TripLog[]
     */
    public function all(): array
    {
        return array_map(static fn(array $row): TripLog => TripLog::fromArray($row), $this->findAllRaw());
    }

    public function find(int $id): ?TripLog
    {
        $row = $this->findByIdRaw($id);

        return $row ? TripLog::fromArray($row) : null;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function allForRole(string $role, int $userId, string $startDate, string $endDate, ?string $status = null, ?int $driverId = null): array
    {
        $sql = $this->baseQuery() . '
            WHERE DATE(COALESCE(tl.check_out_at, r.actual_start_at, r.start_at)) BETWEEN :start_date AND :end_date
              AND r.status IN ("active", "completed")';

        if ($role === 'driver') {
            $sql .= ' AND COALESCE(tl.driver_id, r.assigned_driver_id) = :user_id';
        } elseif ($driverId !== null && $driverId > 0) {
            $sql .= ' AND COALESCE(tl.driver_id, r.assigned_driver_id) = :filter_driver_id';
        }

        if ($status !== null && in_array($status, ['active', 'completed'], true)) {
            $sql .= ' AND r.status = :status';
        }

        $sql .= '
            ORDER BY CASE WHEN r.status = "active" THEN 0 ELSE 1 END ASC,
                     COALESCE(tl.check_out_at, r.actual_start_at, r.start_at) DESC,
                     tl.id DESC';

        $statement = $this->db->prepare($sql);
        $statement->bindValue(':start_date', $startDate);
        $statement->bindValue(':end_date', $endDate);

        if ($role === 'driver') {
            $statement->bindValue(':user_id', $userId, PDO::PARAM_INT);
        } elseif ($driverId !== null && $driverId > 0) {
            $statement->bindValue(':filter_driver_id', $driverId, PDO::PARAM_INT);
        }

        if ($status !== null && in_array($status, ['active', 'completed'], true)) {
            $statement->bindValue(':status', $status);
        }

        $statement->execute();

        return $this->attachPassengerNames($statement->fetchAll());
    }

    /**
     * @return array<string, mixed>|null
     */
    public function findDetailedById(int $id): ?array
    {
        $statement = $this->db->prepare($this->baseQuery() . ' WHERE tl.id = :id LIMIT 1');
        $statement->bindValue(':id', $id, PDO::PARAM_INT);
        $statement->execute();
        $row = $statement->fetch();

        if (!is_array($row)) {
            return null;
        }

        $rows = $this->attachPassengerNames([$row]);
        return $rows[0] ?? null;
    }

    public function completeTravel(
        int $tripLogId,
        ?int $requiredDriverId,
        string $checkInAt,
        float $endOdometerKm,
        ?float $fuelUsedLiters,
        ?string $incidentReport
    ): array {
        $this->db->beginTransaction();

        try {
            $statement = $this->db->prepare(
                'SELECT tl.id,
                        tl.reservation_id,
                        tl.driver_id,
                        tl.check_out_at,
                        tl.start_odometer_km,
                        r.vehicle_id,
                        r.status,
                        r.assigned_driver_id,
                        v.odometer_km AS vehicle_odometer_km
                 FROM trip_logs tl
                 INNER JOIN reservations r ON r.id = tl.reservation_id
                 INNER JOIN vehicles v ON v.id = r.vehicle_id
                 WHERE tl.id = :id
                 LIMIT 1
                 FOR UPDATE'
            );
            $statement->bindValue(':id', $tripLogId, PDO::PARAM_INT);
            $statement->execute();
            $row = $statement->fetch();

            if (!is_array($row)) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Trip log not found.'];
            }

            if ((string) ($row['status'] ?? '') !== 'active') {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Only active trips can be completed.'];
            }

            $tripDriverId = isset($row['driver_id']) ? (int) $row['driver_id'] : null;
            $assignedDriverId = isset($row['assigned_driver_id']) ? (int) $row['assigned_driver_id'] : null;
            $effectiveDriverId = $tripDriverId ?: $assignedDriverId;

            if ($requiredDriverId !== null && $effectiveDriverId !== $requiredDriverId) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Drivers can only complete their own assigned trips.'];
            }

            $checkOutAt = (string) ($row['check_out_at'] ?? '');
            if ($checkOutAt !== '' && strtotime($checkInAt) < strtotime($checkOutAt)) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Return date/time cannot be earlier than departure date/time.'];
            }

            $startOdometerKm = isset($row['start_odometer_km']) ? (float) $row['start_odometer_km'] : null;
            if ($startOdometerKm !== null && $endOdometerKm < $startOdometerKm) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Return odometer cannot be lower than departure odometer.'];
            }

            $distanceKm = $startOdometerKm !== null ? $endOdometerKm - $startOdometerKm : null;
            $distanceKmValue = $distanceKm !== null ? number_format($distanceKm, 2, '.', '') : null;
            $endOdometerValue = number_format($endOdometerKm, 2, '.', '');
            $fuelUsedValue = $fuelUsedLiters !== null ? number_format($fuelUsedLiters, 2, '.', '') : null;
            $incidentReportValue = $incidentReport !== null ? trim($incidentReport) : null;

            $updateTrip = $this->db->prepare(
                'UPDATE trip_logs
                 SET check_in_at = :check_in_at,
                     end_odometer_km = :end_odometer_km,
                     distance_km = :distance_km,
                     fuel_used_liters = :fuel_used_liters,
                     incident_report = :incident_report,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = :id'
            );
            $updateTrip->execute([
                ':id' => $tripLogId,
                ':check_in_at' => $checkInAt,
                ':end_odometer_km' => $endOdometerValue,
                ':distance_km' => $distanceKmValue,
                ':fuel_used_liters' => $fuelUsedValue,
                ':incident_report' => $incidentReportValue,
            ]);

            $reservationId = (int) $row['reservation_id'];
            $completeReservation = $this->db->prepare(
                'UPDATE reservations
                 SET status = "completed",
                     actual_end_at = :actual_end_at,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = :id
                   AND status = "active"'
            );
            $completeReservation->bindValue(':id', $reservationId, PDO::PARAM_INT);
            $completeReservation->bindValue(':actual_end_at', $checkInAt);
            $completeReservation->execute();

            if ($completeReservation->rowCount() <= 0) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Trip could not be marked completed because the reservation is no longer active.'];
            }

            $vehicleId = (int) $row['vehicle_id'];
            $currentVehicleOdometerKm = isset($row['vehicle_odometer_km']) ? (float) $row['vehicle_odometer_km'] : 0.0;
            $vehicleOdometerUpdated = $endOdometerKm > $currentVehicleOdometerKm;
            $updateVehicle = $this->db->prepare(
                'UPDATE vehicles
                 SET odometer_km = CASE
                        WHEN :end_odometer_compare > odometer_km THEN :end_odometer_value
                        ELSE odometer_km
                     END,
                     status = CASE
                        WHEN status = "in_use" THEN "available"
                        ELSE status
                     END,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = :id'
            );
            $updateVehicle->bindValue(':id', $vehicleId, PDO::PARAM_INT);
            $updateVehicle->bindValue(':end_odometer_compare', $endOdometerKm);
            $updateVehicle->bindValue(':end_odometer_value', $endOdometerKm);
            $updateVehicle->execute();

            $vehicleStateStatement = $this->db->prepare(
                'SELECT odometer_km, status
                 FROM vehicles
                 WHERE id = :id
                 LIMIT 1'
            );
            $vehicleStateStatement->bindValue(':id', $vehicleId, PDO::PARAM_INT);
            $vehicleStateStatement->execute();
            $vehicleState = $vehicleStateStatement->fetch();

            $this->db->commit();
            return [
                'ok' => true,
                'error' => null,
                'vehicle_id' => $vehicleId,
                'vehicle_odometer_updated' => $vehicleOdometerUpdated,
                'vehicle_odometer_km' => is_array($vehicleState)
                    ? number_format((float) ($vehicleState['odometer_km'] ?? 0), 2, '.', '')
                    : number_format(max($currentVehicleOdometerKm, $endOdometerKm), 2, '.', ''),
                'vehicle_status' => is_array($vehicleState) ? (string) ($vehicleState['status'] ?? '') : '',
            ];
        } catch (Throwable $throwable) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $throwable;
        }
    }

    /**
     * Update details of a completed trip (admin only).
     *
     * @param int $tripLogId
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function updateCompletedTrip(int $tripLogId, array $data): array
    {
        $this->db->beginTransaction();

        try {
            $statement = $this->db->prepare(
                'SELECT tl.id,
                        tl.reservation_id,
                        tl.driver_id,
                        tl.check_out_at,
                        tl.check_in_at,
                        tl.start_odometer_km,
                        tl.end_odometer_km,
                        tl.distance_km,
                        tl.fuel_used_liters,
                        tl.incident_report,
                        r.reservation_no,
                        r.vehicle_id,
                        r.status,
                        r.assigned_driver_id,
                        v.odometer_km AS vehicle_odometer_km
                 FROM trip_logs tl
                 INNER JOIN reservations r ON r.id = tl.reservation_id
                 INNER JOIN vehicles v ON v.id = r.vehicle_id
                 WHERE tl.id = :id
                 LIMIT 1
                 FOR UPDATE'
            );
            $statement->bindValue(':id', $tripLogId, PDO::PARAM_INT);
            $statement->execute();
            $row = $statement->fetch();

            if (!is_array($row)) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Trip log not found.'];
            }

            if ((string) ($row['status'] ?? '') !== 'completed') {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Only completed trips can have their details edited.'];
            }

            $checkOutAt = (string) ($data['check_out_at'] ?? $row['check_out_at']);
            $checkInAt = (string) ($data['check_in_at'] ?? $row['check_in_at']);

            if ($checkOutAt !== '' && $checkInAt !== '' && strtotime($checkInAt) < strtotime($checkOutAt)) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Return date/time cannot be earlier than departure date/time.'];
            }

            $startOdometerKm = isset($data['start_odometer_km']) ? (float) $data['start_odometer_km'] : (isset($row['start_odometer_km']) ? (float) $row['start_odometer_km'] : 0.0);
            $endOdometerKm = isset($data['end_odometer_km']) ? (float) $data['end_odometer_km'] : (isset($row['end_odometer_km']) ? (float) $row['end_odometer_km'] : 0.0);

            if ($endOdometerKm < $startOdometerKm) {
                $this->db->rollBack();
                return ['ok' => false, 'error' => 'Return odometer cannot be lower than departure odometer.'];
            }

            $distanceKm = max(0.0, round($endOdometerKm - $startOdometerKm, 2));
            $fuelUsedLiters = isset($data['fuel_used_liters']) && $data['fuel_used_liters'] !== null && $data['fuel_used_liters'] !== ''
                ? (float) $data['fuel_used_liters']
                : null;
            $incidentReport = isset($data['incident_report']) ? (is_string($data['incident_report']) ? trim($data['incident_report']) : null) : null;
            $driverId = isset($data['driver_id']) && (int) $data['driver_id'] > 0 ? (int) $data['driver_id'] : null;

            $updateTrip = $this->db->prepare(
                'UPDATE trip_logs
                 SET check_out_at = :check_out_at,
                     check_in_at = :check_in_at,
                     start_odometer_km = :start_odometer_km,
                     end_odometer_km = :end_odometer_km,
                     distance_km = :distance_km,
                     fuel_used_liters = :fuel_used_liters,
                     incident_report = :incident_report,
                     driver_id = COALESCE(:driver_id, driver_id),
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = :id'
            );
            $updateTrip->bindValue(':id', $tripLogId, PDO::PARAM_INT);
            $updateTrip->bindValue(':check_out_at', $checkOutAt);
            $updateTrip->bindValue(':check_in_at', $checkInAt);
            $updateTrip->bindValue(':start_odometer_km', number_format($startOdometerKm, 2, '.', ''));
            $updateTrip->bindValue(':end_odometer_km', number_format($endOdometerKm, 2, '.', ''));
            $updateTrip->bindValue(':distance_km', number_format($distanceKm, 2, '.', ''));
            $updateTrip->bindValue(':fuel_used_liters', $fuelUsedLiters !== null ? number_format($fuelUsedLiters, 2, '.', '') : null, $fuelUsedLiters !== null ? PDO::PARAM_STR : PDO::PARAM_NULL);
            $updateTrip->bindValue(':incident_report', $incidentReport !== '' && $incidentReport !== null ? $incidentReport : null, $incidentReport !== '' && $incidentReport !== null ? PDO::PARAM_STR : PDO::PARAM_NULL);
            $updateTrip->bindValue(':driver_id', $driverId, $driverId !== null ? PDO::PARAM_INT : PDO::PARAM_NULL);
            $updateTrip->execute();

            $reservationId = (int) $row['reservation_id'];
            $updateReservation = $this->db->prepare(
                'UPDATE reservations
                 SET actual_start_at = :actual_start_at,
                     actual_end_at = :actual_end_at,
                     assigned_driver_id = COALESCE(:assigned_driver_id, assigned_driver_id),
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = :id'
            );
            $updateReservation->bindValue(':id', $reservationId, PDO::PARAM_INT);
            $updateReservation->bindValue(':actual_start_at', $checkOutAt);
            $updateReservation->bindValue(':actual_end_at', $checkInAt);
            $updateReservation->bindValue(':assigned_driver_id', $driverId, $driverId !== null ? PDO::PARAM_INT : PDO::PARAM_NULL);
            $updateReservation->execute();

            // Vehicle odometer reconciliation
            $vehicleId = (int) $row['vehicle_id'];
            $currentVehicleOdo = isset($row['vehicle_odometer_km']) ? (float) $row['vehicle_odometer_km'] : 0.0;
            $oldEndOdo = isset($row['end_odometer_km']) ? (float) $row['end_odometer_km'] : 0.0;

            if ($endOdometerKm > $currentVehicleOdo) {
                // Return odometer increased past vehicle current odometer
                $updateVehicle = $this->db->prepare(
                    'UPDATE vehicles
                     SET odometer_km = :odometer_km,
                         updated_at = CURRENT_TIMESTAMP
                     WHERE id = :id'
                );
                $updateVehicle->bindValue(':id', $vehicleId, PDO::PARAM_INT);
                $updateVehicle->bindValue(':odometer_km', number_format($endOdometerKm, 2, '.', ''));
                $updateVehicle->execute();
            } elseif ($endOdometerKm < $currentVehicleOdo && abs($currentVehicleOdo - $oldEndOdo) < 0.01) {
                // The vehicle odometer was based on the old end_odometer_km which was just lowered.
                // Recompute the highest odometer from all sources for this vehicle:
                $maxOdoStmt = $this->db->prepare(
                    'SELECT GREATEST(
                        COALESCE((
                            SELECT MAX(tl2.end_odometer_km)
                            FROM trip_logs tl2
                            INNER JOIN reservations r2 ON r2.id = tl2.reservation_id
                            WHERE r2.vehicle_id = :v1 AND r2.status = "completed"
                        ), 0),
                        COALESCE((
                            SELECT MAX(fl.odometer_km)
                            FROM fuel_logs fl
                            WHERE fl.vehicle_id = :v2
                        ), 0),
                        COALESCE((
                            SELECT MAX(mr.odometer_km)
                            FROM maintenance_records mr
                            WHERE mr.vehicle_id = :v3
                        ), 0)
                    ) AS max_odo'
                );
                $maxOdoStmt->bindValue(':v1', $vehicleId, PDO::PARAM_INT);
                $maxOdoStmt->bindValue(':v2', $vehicleId, PDO::PARAM_INT);
                $maxOdoStmt->bindValue(':v3', $vehicleId, PDO::PARAM_INT);
                $maxOdoStmt->execute();
                $maxRow = $maxOdoStmt->fetch();
                $recomputedOdo = is_array($maxRow) && isset($maxRow['max_odo']) ? (float) $maxRow['max_odo'] : 0.0;

                if ($recomputedOdo > 0) {
                    $updateVehicle = $this->db->prepare(
                        'UPDATE vehicles
                         SET odometer_km = :odometer_km,
                             updated_at = CURRENT_TIMESTAMP
                         WHERE id = :id'
                    );
                    $updateVehicle->bindValue(':id', $vehicleId, PDO::PARAM_INT);
                    $updateVehicle->bindValue(':odometer_km', number_format($recomputedOdo, 2, '.', ''));
                    $updateVehicle->execute();
                }
            }

            $this->db->commit();

            return [
                'ok' => true,
                'error' => null,
                'reservation_no' => (string) ($row['reservation_no'] ?? ''),
                'vehicle_id' => $vehicleId,
                'distance_km' => number_format($distanceKm, 2, '.', ''),
            ];
        } catch (Throwable $throwable) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            throw $throwable;
        }
    }

    private function baseQuery(): string
    {
        return 'SELECT tl.id,
                       tl.reservation_id,
                       r.reservation_no,
                       r.status,
                       r.vehicle_id,
                       v.vehicle_code,
                       CONCAT(v.make, " ", v.model) AS vehicle_name,
                       r.requester_id,
                       CONCAT(req.first_name, " ", req.last_name) AS requester_name,
                       COALESCE(tl.driver_id, r.assigned_driver_id) AS driver_id,
                       CONCAT(dr.first_name, " ", dr.last_name) AS driver_name,
                       r.purpose,
                       r.destination,
                       r.pickup_location_id,
                       pl.name AS pickup_location_name,
                       r.passengers,
                       r.remarks,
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
                       tl.created_at,
                       tl.updated_at
                FROM trip_logs tl
                INNER JOIN reservations r ON r.id = tl.reservation_id
                INNER JOIN vehicles v ON v.id = r.vehicle_id
                INNER JOIN users req ON req.id = r.requester_id
                LEFT JOIN users dr ON dr.id = COALESCE(tl.driver_id, r.assigned_driver_id)
                LEFT JOIN locations pl ON pl.id = r.pickup_location_id';
    }

    /**
     * @param array<int, array<string, mixed>> $rows
     * @return array<int, array<string, mixed>>
     */
    private function attachPassengerNames(array $rows): array
    {
        if ($rows === []) {
            return $rows;
        }

        $reservationIds = [];
        foreach ($rows as $row) {
            if (isset($row['reservation_id']) && (int) $row['reservation_id'] > 0) {
                $reservationIds[] = (int) $row['reservation_id'];
            }
        }
        $reservationIds = array_values(array_unique($reservationIds));

        if ($reservationIds === []) {
            return $rows;
        }

        $placeholders = implode(',', array_fill(0, count($reservationIds), '?'));
        $sql = sprintf(
            'SELECT reservation_id, full_name
             FROM reservation_passengers
             WHERE reservation_id IN (%s)
             ORDER BY id ASC',
            $placeholders
        );

        $statement = $this->db->prepare($sql);
        foreach ($reservationIds as $index => $resId) {
            $statement->bindValue($index + 1, $resId, PDO::PARAM_INT);
        }
        $statement->execute();

        $nameMap = [];
        foreach ($statement->fetchAll() as $pRow) {
            $rId = (int) $pRow['reservation_id'];
            $nameMap[$rId][] = (string) $pRow['full_name'];
        }

        foreach ($rows as &$row) {
            $rId = isset($row['reservation_id']) ? (int) $row['reservation_id'] : 0;
            $row['passenger_names'] = $nameMap[$rId] ?? [];
        }
        unset($row);

        return $rows;
    }
}
