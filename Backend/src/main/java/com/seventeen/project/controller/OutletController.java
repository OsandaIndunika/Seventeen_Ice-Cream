package com.seventeen.project.controller;

import com.seventeen.project.entity.Outlet;
import com.seventeen.project.entity.OutletPerformance;
import com.seventeen.project.service.OutletService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/outlets")
@CrossOrigin(origins = "*")
public class OutletController {

    private final OutletService outletService;

    public OutletController(OutletService outletService) {
        this.outletService = outletService;
    }

    @GetMapping
    public List<Outlet> getAllOutlets() {
        return outletService.getAllOutlets();
    }

    @PostMapping
    public Outlet createOutlet(@RequestBody Outlet outlet) {
        return outletService.createOutlet(outlet);
    }

    @GetMapping("/performance")
    public List<OutletPerformance> getAllPerformance() {
        return outletService.getAllPerformance();
    }

    @PostMapping("/performance")
    public OutletPerformance createPerformance(@RequestBody OutletPerformance performance) {
        return outletService.createPerformance(performance);
    }

    @GetMapping("/summary")
    public Map<String, Object> getSummary() {
        return outletService.getSummary();
    }
}