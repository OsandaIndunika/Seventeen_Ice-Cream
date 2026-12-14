
package com.seventeen.project.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class FactoryEmployeeArchiveService {

    private final JdbcTemplate jdbc;

    public FactoryEmployeeArchiveService(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    @Transactional
    public void archiveEmployee(
            long employeeId,
            String managerEmail
    ) {

        // Verify employee exists and lock the row.
        List<Long> found = jdbc.queryForList(
                """
                SELECT id
                FROM public.employee
                WHERE id = ?
                FOR UPDATE
                """,
                Long.class,
                employeeId
        );

        if (found.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Employee not found"
            );
        }

        // IMPORTANT:
        // Before deploying this method, add a
        // server-side check using your existing
        // fingerprint enrollment repository.
        //
        // Reject archiving if an active fingerprint
        // slot remains assigned to this employee.
        //
        // The exact table/column names were not
        // provided, so they must be integrated
        // with your current fingerprint service.
        //
        // The React button check alone is NOT
        // sufficient for this security requirement.

        // Archive employee without deleting history.
        int updated = jdbc.update(
                """
                UPDATE public.employee
                SET
                    status = 'INACTIVE',
                    archived_at = CURRENT_TIMESTAMP,
                    archived_by = ?
                WHERE id = ?
                  AND archived_at IS NULL
                """,
                managerEmail,
                employeeId
        );

        if (updated == 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Employee has already been removed"
            );
        }

        // Disable login associated with this employee.
        jdbc.update(
                """
                UPDATE public.app_users
                SET
                    enabled = FALSE,
                    password_version =
                        COALESCE(password_version, 0) + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE employee_id = ?
                """,
                employeeId
        );

        // Historical attendance and salary information
        // remain untouched.
    }
}
