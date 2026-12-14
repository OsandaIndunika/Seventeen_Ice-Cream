
package com.seventeen.project.controller;

import com.seventeen.project.service.FactoryEmployeeArchiveService;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

@RestController
@RequestMapping("/api/factory-manager/employees")
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class FactoryEmployeeArchiveController {

    private final FactoryEmployeeArchiveService service;

    public FactoryEmployeeArchiveController(
            FactoryEmployeeArchiveService service
    ) {
        this.service = service;
    }

    // ============================================
    // ARCHIVE EMPLOYEE
    //
    // POST /api/factory-manager/employees/{id}/archive
    //
    // Factory Manager only.
    //
    // Preserves attendance and payroll history.
    // ============================================

    @PostMapping("/{employeeId}/archive")
    public ResponseEntity<Map<String, Object>> archiveEmployee(
            @PathVariable long employeeId,
            Principal principal
    ) {

        service.archiveEmployee(
                employeeId,
                principal.getName()
        );

        return ResponseEntity.ok(
                Map.of(
                        "success", true,
                        "employeeId", employeeId,
                        "message",
                        "Employee removed from active records"
                )
        );
    }
}
