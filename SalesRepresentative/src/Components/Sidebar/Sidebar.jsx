import React from "react";
import { useNavigate } from "react-router-dom";
import {
    FaSignOutAlt,
    FaFileInvoiceDollar,
    FaChartLine,
    FaReply
} from "react-icons/fa";
import "./Sidebar.css";

function Sidebar({
    activeTab,
    onSelectTab,
    isMobileMenuOpen = false,
    onCloseMobileMenu = () => {}
}) {
    const navigate = useNavigate();

    const handleNavClick = (tabName, path) => {
        if (onSelectTab) {
            onSelectTab(tabName);
        }
        onCloseMobileMenu();
        if (path) {
            navigate(path);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("authToken");
        sessionStorage.clear();

        const confirmLogout = window.confirm("Are you sure you want to log out?");
        if (!confirmLogout) return;
        navigate("/");
    };

    return (
        <>
            <aside className={`sidebar ${isMobileMenuOpen ? "mobile-open" : ""}`}>
                <div className="brand">
                    <img src="src/assets/logo.PNG" alt="logo" />
                </div>

                <nav className="nav-menu">
                    <button
                        type="button"
                        className={`nav-item ${activeTab === "Billing" ? "active" : ""}`}
                        onClick={() => handleNavClick("Billing", "/billing")}
                    >
                        <FaFileInvoiceDollar className="nav-icon" />
                        <span>POS &amp; Billing</span>
                        {activeTab === "Billing" && <span className="active-dot"></span>}
                    </button>

                    <button
                        type="button"
                        className={`nav-item ${activeTab === "Daily Reports" ? "active" : ""}`}
                        onClick={() => handleNavClick("Daily Reports", "/dailyReports")}
                    >
                        <FaChartLine className="nav-icon" />
                        <span>Daily Reports</span>
                        {activeTab === "Daily Reports" && <span className="active-dot"></span>}
                    </button>

                    <button
                        type="button"
                        className={`nav-item ${activeTab === "Returns" ? "active" : ""}`}
                        onClick={() => handleNavClick("Returns", "/returns")}
                    >
                        <FaReply className="nav-icon" />
                        <span>Returns</span>
                        {activeTab === "Returns" && <span className="active-dot"></span>}
                    </button>
                </nav>

                <div
                    className="logout-btn"
                    onClick={() => {
                        onCloseMobileMenu();
                        handleLogout();
                    }}
                >
                    <FaSignOutAlt className="nav-icon" />
                    <span>Logout</span>
                </div>
            </aside>

            {isMobileMenuOpen && (
                <div
                    className="mobile-nav-backdrop"
                    onClick={onCloseMobileMenu}
                />
            )}
        </>
    );
}

export default Sidebar;