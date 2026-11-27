import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { logout } from "../services/authService";
import Settings from "../Popup/Settings";

export default function Sidebar() {
  const navigate = useNavigate();
  const [saleOpen, setSaleOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loggedInUser = JSON.parse(localStorage.getItem("loggedInUser"));

  useEffect(() => {
    document.body.classList.toggle("sidebar-mobile-open", mobileMenuOpen);

    return () => {
      document.body.classList.remove("sidebar-mobile-open");
    };
  }, [mobileMenuOpen]);

  const navigateMenu = (path, state) => {
    navigate(path, state ? { state } : undefined);
    setMobileMenuOpen(false);
  };

  const handleSaleToggle = () => {
    setSaleOpen((prev) => {
      const newState = !prev;

      // If opening Sale, close Report
      if (newState) {
        setReportOpen(false);
      }

      return newState;
    });
  };

  const handleLogout = async () => {
    try {
        await logout();
        navigate("/", { replace: true });
    } catch (error) {
        console.error(error);
    }
  };

  const handleReportToggle = () => {
    setReportOpen((prev) => {
      const newState = !prev;

      // If opening Report, close Sale
      if (newState) {
        setSaleOpen(false);
      }

      return newState;
    });
  };

  return (
    <>
      <button
        type="button"
        className={`sidebar-mobile-toggle ${mobileMenuOpen ? "active" : ""}`}
        onClick={() => setMobileMenuOpen((open) => !open)}
        aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={mobileMenuOpen}
      >
        <span></span>
        <span></span>
        <span></span>
      </button>

      {mobileMenuOpen && (
        <button
          type="button"
          className="sidebar-mobile-overlay"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
        ></button>
      )}

    <aside className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
      {/* <button
        type="button"
        className="sidebar-mobile-close"
        onClick={() => setMobileMenuOpen(false)}
        aria-label="Close navigation menu"
      >
        <i className="bi bi-x-lg"></i>
      </button> */}
      <div className="logo">
        <img
          src="/logo.png"
          alt="Logo"
          className="w-16 h-16 rounded-full"
        />
        <h2>Siddheswari Ayurveda</h2>
        <span>Healing Naturally</span>
      </div>

      <div className="sidebar-content">
        <ul className="menu">
          <li className={ window.location.pathname === "/dashboard" ? "active" : "" } onClick={() => navigateMenu("/dashboard")} >
            <i className="bi bi-grid-fill"></i>
            Dashboard
          </li>

          <li className={ window.location.pathname === "/dashboard/ledger" ? "active" : "" } onClick={() => navigateMenu("/dashboard/ledger")} >
            <i className="bi bi-people-fill"></i>
            Ledger
          </li>

          {/* Sale Menu */}
          <li className="menu-parent" onClick={handleSaleToggle}>
            <div className="menu-item">
              <div>
                <i className="bi bi-cash-stack"></i>
                <span>Transaction</span>
              </div>
              <i className={`bi ${ saleOpen ? "bi-chevron-up" : "bi-chevron-down" }`}></i>
            </div>
          </li>

          {saleOpen && (
            <ul className="submenu">
              <li className={ window.location.pathname === "/dashboard/sales" ? "active" : "" } onClick={() => navigateMenu("/dashboard/sales")} >
                <i className="bi bi-tag"></i>
                Sale invoice
              </li>

              <li className={ window.location.pathname === "/dashboard/purchase" ? "active" : "" } onClick={() => navigateMenu("/dashboard/purchase")} >
                <i className="bi bi-cart-check"></i>
                Purchase invoice
              </li>

              <li className={ window.location.pathname === "/dashboard/short-excess" ? "active" : "" } onClick={() => navigateMenu("/dashboard/short-excess")} >
                <i className="bi bi-arrow-left-right"></i>
                Short &amp; Excess
              </li>

              <li className={ window.location.pathname === "/dashboard/expiry-return" ? "active" : "" } onClick={() => navigateMenu("/dashboard/expiry-return")} >
                <i className="bi bi-arrow-repeat"></i>
                Expiry & Return
              </li>

              <li className={ window.location.pathname === "/dashboard/outstanding" ? "active" : "" } onClick={() => navigateMenu("/dashboard/outstanding")} >
                <i className="bi bi-cash-stack"></i>
                Outstanding
              </li>
            </ul>
          )}

          {/* Report Menu */}
          <li className="menu-parent" onClick={handleReportToggle}>
            <div className="menu-item">
              <div>
                <i className="bi bi-file-earmark-bar-graph-fill"></i>
                <span>Report</span>
              </div>
              <i className={`bi ${ reportOpen ? "bi-chevron-up" : "bi-chevron-down" }`}></i>
            </div>
          </li>

          {reportOpen && (
            <ul className="submenu">
              <li className={ window.location.pathname === "/dashboard/analytics" ? "active" : "" } onClick={() => navigateMenu("/dashboard/analytics")} >
                <i className="bi bi-graph-up"></i>
                Analytics
              </li>

              <li className={ window.location.pathname === "/dashboard/stock-report" ? "active" : "" } onClick={() => navigateMenu("/dashboard/stock-report")} >
                <i className="bi bi-box-seam"></i>
                Stock Report
              </li>

              {loggedInUser?.role?.toLowerCase() === "admin" && (
                <li className={
                    window.location.pathname === "/dashboard/staff-report"
                      ? "active"
                      : ""
                  }
                  onClick={() => navigateMenu("/dashboard/staff-report")}
                >
                  <i className="bi bi-people-fill"></i>
                  Staff Report
                </li>
              )}
            </ul>
          )}

          {/* Admin Menu */}
          {loggedInUser?.role?.toLowerCase() === "admin" && (
            <>
              <li className={ window.location.pathname === "/dashboard/offer" ? "active" : "" } onClick={() => navigateMenu("/dashboard/offer")}>
                <i className="bi bi-tag"></i>
                Offer
              </li>

              <li className={ window.location.pathname === "/dashboard/shop" ? "active" : "" } onClick={() => navigateMenu("/dashboard/shop")}>
                <i className="bi bi-cart"></i>
                Shop
              </li>
            </>
          )}
        </ul>
      </div>

      <div className="sidebar-footer gap-1 flex">
        {loggedInUser?.role?.toLowerCase() === "admin" && (
        <button className="settings-btn" onClick={() => setSettingsOpen(true)}>
            <i className="bi bi-gear"></i>
            Settings
        </button>
        )}
        <button className="logout-btn" onClick={handleLogout}>
            <i className="bi bi-box-arrow-right"></i>
            Logout
        </button>
      </div>
    </aside>
    <Settings show={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}