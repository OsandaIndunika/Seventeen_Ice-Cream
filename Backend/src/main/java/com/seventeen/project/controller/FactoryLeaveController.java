
package com.seventeen.project.controller;

import java.security.Principal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/factory-manager/leaves")
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class FactoryLeaveController {

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private final JdbcTemplate jdbc;

    public FactoryLeaveController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record ReviewBody(String comment) {}

    // =====================================================
    // GET ALL EMPLOYEE LEAVE REQUESTS
    //
    // GET /api/factory-manager/leaves
    //
    // Optional:
    // ?status=PENDING
    // =====================================================

    @GetMapping
    @Transactional(readOnly = true)
    public List<Map<String, Object>> listRequests(
            @RequestParam(required = false)
            String status
    ) {

        String normalized =
                status == null
                    ? "ALL"
                    : status.trim().toUpperCase();

        if (!List.of(
                "ALL",
                "PENDING",
                "APPROVED",
                "REJECTED",
                "CANCELLED"
        ).contains(normalized)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid leave status filter"
            );
        }

        return jdbc.queryForList(
                """
                SELECT
                    l.id AS "leaveId",
                    l.employee_id AS "employeeId",
                    e.full_name AS "employeeName",
                    l.leave_date AS "leaveDate",
                    l.leave_type AS "leaveType",
                    l.reason,
                    l.status,
                    l.manager_comment AS "managerComment",
                    l.reviewed_by AS "reviewedBy",
                    l.reviewed_at AS "reviewedAt",
                    l.created_at AS "createdAt"

                FROM public.employee_leave_requests l

                JOIN public.employee e
                  ON e.id = l.employee_id

                WHERE (? = 'ALL' OR l.status = ?)

                ORDER BY
                    CASE WHEN l.status = 'PENDING'
                         THEN 0 ELSE 1 END,
                    l.leave_date ASC,
                    l.id DESC
                """,
                normalized,
                normalized
        );
    }

    // =====================================================
    // APPROVE LEAVE
    //
    // POST /api/factory-manager/leaves/{id}/approve
    //
    // Manager identity from JWT.
    // =====================================================

    @PostMapping("/{leaveId}/approve")
    @Transactional
    public Map<String, Object> approveLeave(
            @PathVariable long leaveId,
            Principal principal
    ) {

        String reviewer = reviewer(principal);

        LocalDate today =
                LocalDate.now(FACTORY_ZONE);

        // No backdated approval.
        // Pending request must still be
        // for today or a future date.

        int changed = jdbc.update(
                """
                UPDATE public.employee_leave_requests
                SET
                    status = 'APPROVED',
                    manager_comment = NULL,
                    reviewed_by = ?,
                    reviewed_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                  AND status = 'PENDING'
                  AND leave_date >= ?
                """,
                reviewer,
                leaveId,
                Date.valueOf(today)
        );

        if (changed != 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only pending leave requests for " +
                    "today or future dates can be approved"
            );
        }

        return Map.of(
                "leaveId", leaveId,
                "status", "APPROVED",
                "message", "Leave request approved"
        );
    }

    // =====================================================
    // REJECT LEAVE
    //
    // POST /api/factory-manager/leaves/{id}/reject
    //
    // A reason is required.
    // =====================================================

    @PostMapping("/{leaveId}/reject")
    @Transactional
    public Map<String, Object> rejectLeave(
            @PathVariable long leaveId,
            @RequestBody ReviewBody body,
            Principal principal
    ) {

        String reviewer = reviewer(principal);

        String comment =
                body == null || body.comment() == null
                    ? ""
                    : body.comment().trim();

        if (comment.length() < 3 ||
                comment.length() > 500) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Rejection reason must contain " +
                    "3 to 500 characters"
            );
        }

        int changed = jdbc.update(
                """
                UPDATE public.employee_leave_requests
                SET
                    status = 'REJECTED',
                    manager_comment = ?,
                    reviewed_by = ?,
                    reviewed_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                  AND status = 'PENDING'
                """,
                comment,
                reviewer,
                leaveId
        );

        if (changed != 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only pending leave requests can be rejected"
            );
        }

        return Map.of(
                "leaveId", leaveId,
                "status", "REJECTED",
                "message", "Leave request rejected"
        );
    }

    // =====================================================
    // UPCOMING APPROVED LEAVES
    //
    // GET /api/factory-manager/leaves/approved/upcoming
    // =====================================================

    @GetMapping("/approved/upcoming")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> upcomingLeaves() {

        return jdbc.queryForList(
                """
                SELECT
                    l.id AS "leaveId",
                    l.employee_id AS "employeeId",
                    e.full_name AS "employeeName",
                    l.leave_date AS "leaveDate",
                    l.leave_type AS "leaveType",
                    l.status

                FROM public.employee_leave_requests l

                JOIN public.employee e
                  ON e.id = l.employee_id

                WHERE l.status = 'APPROVED'
                  AND l.leave_date >= ?

                ORDER BY l.leave_date, e.full_name
                """,
                Date.valueOf(
                        LocalDate.now(FACTORY_ZONE)
                )
        );
    }

    // =====================================================
    // JWT MANAGER IDENTITY
    // =====================================================

    private String reviewer(Principal principal) {

        if (principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Factory Manager authentication required"
            );
        }

        return principal.getName();
    }
}
