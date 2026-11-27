import { useState, useEffect } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import "../CSS/Dashboard.css"; 
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";
import AddPatient from "../Popup/TakeAppointment";
import AddDoctor from "../Popup/AddDoctor";
import AddRemedies from "../Popup/AddRemedies";
import AddStaff from "../Popup/AddStaff";
import AddCustomer from "../Popup/AddCustomer";
import { changePassword, addStaff } from "../services/authService";
import { subscribeCustomers } from "../services/customerService";
import { subscribePatients } from "../services/patientService";
import { apiFetch } from "../api/apiClient";
import { addRemedy } from "../services/remedyService";

export default function Dashboard() {
  const navigate = useNavigate();
  const [showAppointmentPopup, setShowAppointmentPopup] = useState(false);
  const [showDoctorPopup, setShowDoctorPopup] = useState(false);
  const [showRemediesPopup, setShowRemediesPopup] = useState(false);
  const [showStaffPopup, setShowStaffPopup] = useState(false);
  const [showCustomerPopup, setShowCustomerPopup] = useState(false);
  const [appointments, setAppointments] = useState([]);
  const [customerCount, setCustomerCount] = useState(0);
  const [analyticsStats, setAnalyticsStats] = useState(null);

  const [showChangePassword, setShowChangePassword] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const loggedInUser = JSON.parse(
    localStorage.getItem("loggedInUser")
  );

  const handleAddRemedy = async (remedyData) => {
    try {
      const res = await addRemedy(remedyData);
      const name = res.remedy?.name || "Remedy";
      toast.success(`${name} saved successfully.`);
    } catch (err) {
      console.error("Error adding remedy:", err);
      toast.error(err.message || "Failed to save remedy.");
    }
  };

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await apiFetch("/analytics/overview");
        if (res.ok) {
          const data = await res.json();
          if (data.stats) setAnalyticsStats(data.stats);
        }
      } catch (err) {
        console.error("Error loading analytics:", err);
      }
    };
    fetchAnalytics();

    const unsubscribeCustomers = subscribeCustomers((customers) => {
      setCustomerCount(customers.length);
    });

    const unsubscribePatients = subscribePatients((patients) => {
      const today = new Date().toISOString().split("T")[0];
      const upcoming = patients.filter(
        (appointment) =>
          appointment.appointmentDate > today &&
          (appointment.status || "Pending") !== "Completed" &&
          (appointment.status || "Pending") !== "Cancelled"
      );

      // Sort upcoming appointments by date (soonest first)
      const sorted = upcoming.sort(
        (a, b) => new Date(a.appointmentDate) - new Date(b.appointmentDate)
      );

      setAppointments(sorted);
    });

    return () => {
      unsubscribeCustomers();
      unsubscribePatients();
    };
  }, []);

  if (!loggedInUser) {
    return <Navigate to="/" replace />;
  }

  const shortcuts = [
    {
      title: "Take Appointment",
      icon: "bi-person-plus-fill",
      color: "#2e7d32",
      action: () => setShowAppointmentPopup(true),
    },
    {
      title: "Add Remedies",
      icon: "bi-capsule-pill",
      color: "#2e7d32",
      action: () => setShowRemediesPopup(true),
    },
    {
      title: "Add Staff",
      icon: "bi-person-fill",
      color: "#1976d2",
      action: () => setShowStaffPopup(true),
    },
    {
      title: "Add Customer",
      icon: "bi-people-fill",
      color: "#8e24aa",
      action: () => setShowCustomerPopup(true),
    },
    {
      title: "Add Doctor",
      icon: "bi-person-badge-fill",
      color: "#ef6c00",
      action: () => setShowDoctorPopup(true),
    },
  ];

  const stats = [
    {
      title: "Total Customers",
      value: analyticsStats?.customers ?? customerCount,
      icon: "bi-people-fill",
      route: "/dashboard/ledger",
    },
    {
      title: "Appointments",
      value: appointments.length || analyticsStats?.appointments || 0,
      icon: "bi-calendar-check-fill",
      route: "/dashboard/appointments",
    },
    {
      title: "Stock Amount",
      value: `₹${Number(analyticsStats?.stockAmount || 0).toLocaleString("en-IN")}`,
      icon: "bi-box-seam-fill",
      route: "/dashboard/stock-report",
    },
    {
      title: "Performance",
      value: `${analyticsStats?.performance ?? 0}%`,
      icon: "bi-graph-up-arrow",
      route: "/dashboard/analytics",
    },
  ];

  const handleChangePassword = async () => {
    // Current password required
    if (!passwordForm.currentPassword.trim()) {
      toast.warning("Enter current password");
      return;
    }

    // New password required
    if (!passwordForm.newPassword.trim()) {
      toast.warning("Enter new password");
      return;
    }

    // Confirm password required
    if (!passwordForm.confirmPassword.trim()) {
      toast.warning("Confirm your new password");
      return;
    }

    // New & confirm password check
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New password and confirm password do not match");
      return;
    }

    try {
      await changePassword(
        loggedInUser.username,
        passwordForm.currentPassword,
        passwordForm.newPassword
      );

      toast.success("Password changed successfully");

      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });

      setShowChangePassword(false);
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <div className="dashboard">
      {/* Sidebar */}
      <Sidebar />

      {/* Main Wrapper */}
      <div className="dashboard-wrapper">
        {/* Header */}
        <Header />

        {/* Main Content */}
        <main className="dashboard-content">
          {/* Stats Section */}
          <section className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {stats.map((item, index) => (
              <div key={index} className="stat-box" onClick={() => { navigate(item.route) }} >
                <i
                  className={`bi ${item.icon}`}
                  style={{
                    fontSize: "2rem",
                    color: "#2e7d32",
                  }}
                ></i>

                <h3>{item.title}</h3>
                <p>{item.value}</p>
              </div>
            ))}
          </section>

          {/* Appointments & Notifications */}
          <section className="dashboard-grid">
            {/* Appointments */}
            <div className="card">
              <div className="flex justify-between mb-2">
                <h5>Appointments</h5>
                <button className="btn btn-outline-success px-3 py-1" onClick={() => navigate("/dashboard/appointments")}>
                  <i className="bi bi-arrow-right"></i>
                </button>
              </div>

              <div className="table-responsive">
                <table className="dashboard-table">
                  <thead>
                    <tr>
                      <th className="text-center">Patient Name</th>
                      <th className="text-center">Date</th>
                      <th className="appointment-problem text-center">Problem</th>
                      <th className="appointment-doctor text-center">Doctor</th>
                    </tr>
                  </thead>

                  <tbody>
                    {appointments.length > 0 ? (
                      appointments.map((appointment, index) => (
                        <tr key={index} className="text-center">
                          <td>{appointment.patientName}</td>
                          <td>{appointment.appointmentDate}</td>
                          <td className="appointment-problem">{appointment.notes}</td>
                          <td className="appointment-doctor">{appointment.doctor}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="4" className="no-data">
                          <i className="bi bi-calendar-x"></i>
                          <p>No appointments found</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="card p-3! md:p-4! rounded-xl">

              {/* Header */}
              <div className="flex justify-between items-center mb-3 md:mb-4">
                <div>
                  <h5 className="text-sm! md:text-lg! font-bold mb-0! text-green-800">
                    Quick Actions
                  </h5>
                  <small className="text-[10px] md:text-xs text-gray-500">
                    Frequently used actions
                  </small>
                </div>

                <i className="bi bi-lightning-charge-fill text-green-700 text-lg md:text-2xl"></i>
              </div>

              {/* Actions Grid */}
              <div className="grid grid-cols-2 md:grid-cols-1 gap-2">

                {shortcuts
                  .filter((item) => {
                    const role = loggedInUser?.role?.toLowerCase();

                    if (role === "admin") {
                      return item.title !== "Take Appointment";
                    }

                    if (role === "staff") {
                      return (
                        item.title !== "Add Staff" &&
                        item.title !== "Add Doctor" &&
                        item.title !== "Add Remedies"
                      );
                    }

                    return false;
                  })
                  .map((item, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={item.action}
                      className="shortcut-card flex! flex-row! items-center! gap-2! md:gap-4! p-2! md:px-4! md:py-2! rounded-xl! min-w-0! w-full! text-left! shadow-sm! hover:shadow-md! active:scale-[0.98] transition-all duration-200"
                    >

                      {/* Icon */}
                      <div
                        className="shortcut-icon-box h-9! w-9! min-w-9! md:h-10! md:w-10! md:min-w-10! rounded-lg! text-sm! shrink-0"
                        style={{ backgroundColor: item.color }}
                      >
                        <i className={`bi ${item.icon}`}></i>
                      </div>

                      {/* Title */}
                      <div className="shortcut-content min-w-0!">
                        <span className="shortcut-title text-[11px]! md:text-sm! font-semibold! leading-tight! whitespace-normal! wrap-break-word!">
                          {item.title}
                        </span>
                      </div>

                      {/* Arrow */}
                      <i className="bi bi-arrow-right shortcut-arrow hidden! md:block! text-lg! shrink-0"></i>

                    </button>
                  ))}
              </div>
            </div>
          </section>

          <section className="d-flex justify-content-center align-items-center">
            <button className="btn btn-outline-danger" onClick={() => setShowChangePassword(true)}>
              <i className="bi bi-key-fill me-2"></i>
              Change Password
            </button>
          </section>
        </main>

        {showChangePassword && (
          <div className="modal fade show d-block">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Change Password</h5>
                  <button
                    className="btn-close"
                    onClick={() => setShowChangePassword(false)}
                  >&times;</button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label>Current Password</label>
                    <input
                      type="password"
                      className="form-control"
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          currentPassword: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="mb-3">
                    <label>New Password</label>
                    <input
                      type="password"
                      className="form-control"
                      value={passwordForm.newPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          newPassword: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="mb-3">
                    <label>Confirm Password</label>
                    <input
                      type="password"
                      className="form-control"
                      value={passwordForm.confirmPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          confirmPassword: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-secondary" onClick={() => setShowChangePassword(false)}>Cancel</button>
                  <button className="btn btn-danger" onClick={handleChangePassword}>Update Password</button>
                </div>
              </div>
            </div>
          </div>
        )}

        <AddPatient
          show={showAppointmentPopup}
          onClose={() => setShowAppointmentPopup(false)}
        />
        <AddDoctor
          show={showDoctorPopup}
          onClose={() => setShowDoctorPopup(false)}
        />

        <AddRemedies
          show={showRemediesPopup}
          onClose={() => setShowRemediesPopup(false)}
          onSave={handleAddRemedy}
        />

        <AddStaff
          show={showStaffPopup}
          onClose={() => setShowStaffPopup(false)}
          onSave={addStaff}
        />

        <AddCustomer
          show={showCustomerPopup}
          onClose={() => setShowCustomerPopup(false)}
        />
      </div>
    </div>
  );
}