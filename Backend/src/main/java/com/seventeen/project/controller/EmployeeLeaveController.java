
package com.seventeen.project.controller;

import com.seventeen.project.service.EmployeePayrollService;

import java.security.Principal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/employee/leaves")
@PreAuthorize("hasRole('EMPLOYEE')")
public class EmployeeLeaveController {

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private final JdbcTemplate jdbc;

    private final EmployeePayrollService payrollService;

    public EmployeeLeaveController(
            JdbcTemplate jdbc,
            EmployeePayrollService payrollService
    ) {
        this.jdbc = jdbc;
        this.payrollService = payrollService;
    }

    // =====================================================
    // REQUEST BODY
    // =====================================================

    public record LeaveRequestBody(
            String leaveDate,
            String leaveType,
            String reason
    ) {}

    // =====================================================
    // AUTHENTICATED EMPLOYEE
    // =====================================================

    private long employeeId(Principal principal) {

        if (principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Employee authentication required"
            );
        }

        return payrollService.getEmployeeIdByEmail(
                principal.getName()
        );
    }

    // =====================================================
    // GET MY LEAVE REQUESTS
    //
    // GET /api/employee/leaves
    // =====================================================

    @GetMapping
    @Transactional(readOnly = true)
    public List<Map<String, Object>> myLeaves(
            Principal principal
    ) {

        long id = employeeId(principal);

        return jdbc.queryForList(
                """
                SELECT
                    id AS "leaveId",
                    employee_id AS "employeeId",
                    leave_date AS "leaveDate",
                    leave_type AS "leaveType",
                    reason,
                    status,
                    manager_comment AS "managerComment",
                    reviewed_by AS "reviewedBy",
                    reviewed_at AS "reviewedAt",
                    created_at AS "createdAt"
                FROM public.employee_leave_requests
                WHERE employee_id = ?
                ORDER BY leave_date DESC, id DESC
                """,
                id
        );
    }

    // =====================================================
    // SUBMIT LEAVE REQUEST
    //
    // POST /api/employee/leaves
    //
    // TODAY OR FUTURE ONLY.
    // =====================================================

    @PostMapping
    @Transactional
    public Map<String, Object> requestLeave(
            Principal principal,
            @RequestBody LeaveRequestBody body
    ) {

        long id = employeeId(principal);

        if (body == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Leave request is required"
            );
        }

        LocalDate leaveDate;

        try {
            leaveDate = LocalDate.parse(
                    body.leaveDate()
            );
        } catch (Exception ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Leave date must be YYYY-MM-DD"
            );
        }

        LocalDate today =
                LocalDate.now(FACTORY_ZONE);

        if (leaveDate.isBefore(today)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Leave date cannot be in the past"
            );
        }

        String leaveType =
                body.leaveType() == null
                    ? ""
                    : body.leaveType()
                        .trim()
                        .toUpperCase(Locale.ROOT);

        if (!List.of(
                "ANNUAL",
                "CASUAL",
                "SICK"
        ).contains(leaveType)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid leave type"
            );
        }

        String reason =
                body.reason() == null
                    ? ""
                    : body.reason().trim();

        if (reason.length() < 5 ||
                reason.length() > 500) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Reason must contain 5 to 500 characters"
            );
        }

        // =================================================
        // CREATE PENDING REQUEST
        //
        // The unique partial index prevents
        // duplicate active leave requests.
        // =================================================

        try {

            List<Map<String, Object>> inserted =
                    jdbc.queryForList(
                            """
                            INSERT INTO public.employee_leave_requests (
                                employee_id,
                                leave_date,
                                leave_type,
                                reason,
                                status
                            )
                            VALUES (?, ?, ?, ?, 'PENDING')
                            RETURNING id AS "leaveId"
                            """,
                            id,
                            Date.valueOf(leaveDate),
                            leaveType,
                            reason
                    );

            long leaveId =
                    ((Number) inserted.get(0)
                            .get("leaveId")).longValue();

            return Map.of(
                    "leaveId", leaveId,
                    "employeeId", id,
                    "leaveDate", leaveDate.toString(),
                    "leaveType", leaveType,
                    "status", "PENDING",
                    "message",
                    "Leave request submitted. " +
                    "Factory Manager approval is required."
            );

        } catch (DataIntegrityViolationException ex) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An active leave request already " +
                    "exists for this date",
                    ex
            );
        }
    }

    // =====================================================
    // CANCEL MY PENDING REQUEST
    //
    // POST /api/employee/leaves/{leaveId}/cancel
    //
    // Approved requests cannot be cancelled here.
    // =====================================================

    @PostMapping("/{leaveId}/cancel")
    @Transactional
    public Map<String, Object> cancelLeave(
            Principal principal,
            @PathVariable long leaveId
    ) {

        long id = employeeId(principal);

        if (leaveId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid leave request ID"
            );
        }

        int changed = jdbc.update(
                """
                UPDATE public.employee_leave_requests
                SET
                    status = 'CANCELLED',
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                  AND employee_id = ?
                  AND status = 'PENDING'
                """,
                leaveId,
                id
        );

        if (changed != 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only your pending leave requests " +
                    "can be cancelled"
            );
        }

        return Map.of(
                "leaveId", leaveId,
                "status", "CANCELLED",
                "message", "Leave request cancelled"
        );
    }
}
