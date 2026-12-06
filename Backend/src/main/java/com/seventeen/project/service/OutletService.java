package com.seventeen.project.service;

import com.seventeen.project.entity.Outlet;
import com.seventeen.project.entity.OutletPerformance;
import com.seventeen.project.repository.OutletPerformanceRepository;
import com.seventeen.project.repository.OutletRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class OutletService {

    private final OutletRepository outletRepository;
    private final OutletPerformanceRepository performanceRepository;

    public OutletService(OutletRepository outletRepository,
                         OutletPerformanceRepository performanceRepository) {
        this.outletRepository = outletRepository;
        this.performanceRepository = performanceRepository;
    }

    public List<Outlet> getAllOutlets() {
        return outletRepository.findAll();
    }

    public Outlet createOutlet(Outlet outlet) {
        return outletRepository.save(outlet);
    }

    public List<OutletPerformance> getAllPerformance() {
        return performanceRepository.findAllByOrderByRecordDateDesc();
    }

    public OutletPerformance createPerformance(OutletPerformance performance) {
        return performanceRepository.save(performance);
    }

    public Map<String, Object> getSummary() {
        long activeOutlets = outletRepository.countByActiveTrue();
        List<OutletPerformance> performances = performanceRepository.findAll();

        BigDecimal totalSales = BigDecimal.ZERO;
        long lowStockCount = 0;

        for (OutletPerformance p : performances) {
            if (p.getSalesAmount() != null) {
                totalSales = totalSales.add(p.getSalesAmount());
            }
            if (p.getStockStatus() != null && p.getStockStatus().toLowerCase().contains("low")) {
                lowStockCount++;
            }
        }

        Map<String, Object> summary = new HashMap<>();
        summary.put("totalSales", totalSales);
        summary.put("activeOutlets", activeOutlets);
        summary.put("lowStockAlerts", lowStockCount);
        return summary;
    }
}