package com.seventeen.project.repository;

import com.seventeen.project.entity.OutletPerformance;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface OutletPerformanceRepository extends JpaRepository<OutletPerformance, Long> {

    List<OutletPerformance> findAllByOrderByRecordDateDesc();

    List<OutletPerformance> findByOutletId(Long outletId);

    List<OutletPerformance> findByMonthNameIgnoreCase(String monthName);
}