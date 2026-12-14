
package com.seventeen.project.controller;

import com.seventeen.project.service.EmployeePasswordService;

import java.util.Map;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/factory-manager/employee-passwords")
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class ManagerEmployeePasswordController {

    private final EmployeePasswordService passwordService;

    public ManagerEmployeePasswordController(
            EmployeePasswordService passwordService
    ) {
        this.passwordService = passwordService;
    }
    // RESET EMPLOYEE PASSWORD
    @PostMapping("/{employeeId}/reset")
    public Map<String, Object> resetPassword(
            @PathVariable long employeeId
    ) {
        return passwordService.resetEmployeePassword(
                employeeId
        );
    }
}
