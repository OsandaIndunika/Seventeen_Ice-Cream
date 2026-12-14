
import OutletManagerOperations from "../components/outlet/OutletManagerOperations";

// =====================================================
// OUTLET MANAGER DASHBOARD
//
// All outlet operations are managed by the updated
// OutletManagerOperations.jsx component.
//
// Existing functionality:
//
// - Outlet manager shift controls
// - Employee attendance through shift management
// - Packaged ice cream retail billing
// - Production batch selection
// - Cone and waffle cup billing
// - Combined retail shopping cart
// - Admin-controlled retail prices
// - Automatic retail price refresh
// - Cash payment processing
// - Duplicate sale prevention
// - Defreezer 1 selling stock
// - Defreezer 2 backroom stock
// - Production batch inventory
// - Inventory searching and filtering
// - Low stock alerts
// - Internal freezer stock transfers
// - Stock receipts from sales vehicles
// - Daily retail sales reports
//
// Newly integrated functionality:
//
// - Saved retail invoice viewing
// - Invoice history
// - Invoice PDF downloading
// - Invoice printing
// - Sales reporting date filters
// - Sales summary cards
// - Best-selling product rankings
// - Packaged and serving product analysis
// - Product sales charts
// - Daily sales reports
// - CSV report exporting
// - Automatic sales report refreshing
//
// All existing API calls, authentication handling,
// cart calculations, stock validations and sale
// processing remain inside OutletManagerOperations.
//
// This prevents duplicate API requests and avoids
// maintaining an outdated version of the POS system.
// =====================================================

export default function OutletManagerDashboard({
  onLogout,
}) {
  return (
    <OutletManagerOperations
      onLogout={onLogout}
    />
  );
}
