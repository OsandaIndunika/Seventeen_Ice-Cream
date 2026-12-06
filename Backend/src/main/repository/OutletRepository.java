package com.seventeen.project.repository;

import com.seventeen.project.entity.Outlet;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface OutletRepository extends JpaRepository<Outlet, Long> {

    List<Outlet> findByActiveTrue();

    long countByActiveTrue();

    List<Outlet> findByLocationContainingIgnoreCase(String location);
}