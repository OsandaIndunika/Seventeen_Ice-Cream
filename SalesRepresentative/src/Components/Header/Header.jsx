import React from "react";
import { FaCircle, FaBars } from "react-icons/fa";
import "./Header.css";

function Header({
    title = "Downtown Outlet",
    subtitle = "OPEN . SHIFT MORNING",
    userName = "Sarah Jenkis",
    userRole = "OUTLET MANAGER",
    isMobileMenuOpen = false,
    onToggleMobileMenu = () => {},
    leftIcon = null
}) {
    const getUserInitials = (name) => {
        if (!name) return "";
        const parts = name.trim().split(" ");
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return name.substring(0, 2).toUpperCase();
    };

    return (
        <header className="top-header">
            <div className="header-left">
                <button
                    type="button"
                    className="hamburger-btn"
                    aria-label="Toggle navigation menu"
                    aria-expanded={isMobileMenuOpen}
                    onClick={onToggleMobileMenu}
                >
                    <FaBars />
                </button>

                <div className="status-indicator">
                    <span className="indicator-icon">
                        {leftIcon || <FaCircle />}
                    </span>
                </div>
                <div>
                    <div className="route-code">{title}</div>
                    <div className="route-subtext">{subtitle}</div>
                </div>
            </div>

            <div className="header-right">
                <div className="user-info">
                    <div className="user-name">{userName}</div>
                    <div className="user-role">{userRole}</div>
                </div>
                <span className="user-avatar-dot">{getUserInitials(userName)}</span>
            </div>
        </header>
    );
}

export default Header;