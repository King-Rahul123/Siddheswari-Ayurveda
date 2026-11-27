import { useState, useEffect } from "react";
import "../CSS/Dashboard.css";
import "../CSS/Appointment.css";
import Header from "../Components/Header";
import Sidebar from "../Components/Sidebar";
import TakeAppointment from "../Popup/TakeAppointment";
import AddDoctor from "../Popup/AddDoctor";

import { subscribePatients } from "../services/patientService";

export default function Appointment() {

    const [patients, setPatients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [selectedDate, setSelectedDate] = useState("");

    const [showAppointmentForm, setShowAppointmentForm] = useState(false);
    const [showDoctorPopup, setShowDoctorPopup] = useState(false);

    const [selectedPatient, setSelectedPatient] = useState(null);
    const [editMode, setEditMode] = useState(false);
    const loggedInUser = JSON.parse(localStorage.getItem("loggedInUser"));
    const isAdmin = loggedInUser?.role?.toLowerCase() === "admin";


    const [showExportPopup, setShowExportPopup] = useState(false);

    const exportToExcel = () => {
        console.log("Export Excel");
        setShowExportPopup(false);
    };

    const exportToCSV = () => {
        console.log("Export CSV");
        setShowExportPopup(false);
    };

    const today = new Date().toISOString().split("T")[0];

    const filteredPatients = patients.filter((item) => {
        const keyword = searchTerm.toLowerCase();

        const matchesSearch =
            (item.name || item.patientName || "").toLowerCase().includes(keyword) ||
            (item.phone || "").includes(searchTerm) ||
            (item.doctor || "").toLowerCase().includes(keyword);

        const matchesStatus =
            statusFilter === "" ||
            (item.status || "Pending") === statusFilter;

        const matchesDate =
            selectedDate === "" || item.appointmentDate === selectedDate;

        return matchesSearch && matchesStatus && matchesDate;
    });

    useEffect(() => {

        const unsubscribe = subscribePatients((data) => {
            setPatients(data);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const todayCount = patients.filter(
        a => a.appointmentDate === today
    ).length;

    const upcomingCount = patients.filter(
        a =>
            new Date(a.appointmentDate) > new Date(today) &&
            (a.status || "Pending") !== "Completed" &&
            (a.status || "Pending") !== "Cancelled"
    ).length;

    const completedCount = patients.filter(
        a => (a.status || "Pending") === "Completed"
    ).length;

    const cancelledCount = patients.filter(
        a => (a.status || "Pending") === "Cancelled"
    ).length;

    return (
        <div className="dashboard">
            <Sidebar />
            <div className="dashboard-wrapper">
                <Header />
                <main className="dashboard-content">
                    <div className="appointment-header">
                        <div>
                            <h2>Appointment Management</h2>

                            <p className="text-gray-600 text-sm">
                                Manage all customer appointments efficiently
                            </p>
                        </div>

                        <div className="appointment-header-actions grid grid-cols-2 gap-3">
                            {selectedDate && (
                                <button
                                    type="button"
                                    className="text-xs text-red-500 font-bold px-3 py-2 transition flex items-center gap-1 h-10"
                                    onClick={() => setSelectedDate("")}
                                    title="Clear date filter"
                                >
                                    <i className="bi bi-arrow-clockwise"></i>
                                </button>
                            )}

                            {isAdmin && (
                                <button className="add-doctor-btn" onClick={() => setShowDoctorPopup(true)}>
                                    <i className="bi bi-plus-circle-fill"></i>
                                    Add Doctor
                                </button>
                            )}

                            <button
                                className="add-appointment-btn"
                                onClick={() => {
                                    setSelectedPatient(null);
                                    setEditMode(false);
                                    setShowAppointmentForm(true);
                                }}
                            >
                                <i className="bi bi-calendar-plus-fill"></i>
                                New Appointment
                            </button>
                        </div>
                    </div>

                    {showAppointmentForm ? (
                        <TakeAppointment
                            show={true}
                            patient={selectedPatient}
                            editMode={editMode}
                            viewMode={selectedPatient !== null && !editMode}
                            onClose={() => {
                                setShowAppointmentForm(false);
                                setEditMode(false);
                                setSelectedPatient(null);
                            }}
                        />
                    ) : (
                        <>
                        {/* Toolbar */}
                        <div className="appointment-toolbar">
                            <div className="search-box">
                                <i className="bi bi-search"></i>
                                <input
                                    type="text"
                                    placeholder="Search by customer, phone or doctor..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>

                            <div className="toolbar-right">
                                <select className="appointment-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                    <option value="">All Status</option>
                                    <option value="Pending">Pending</option>
                                    <option value="Confirmed">Confirmed</option>
                                    <option value="Completed">Completed</option>
                                    <option value="Cancelled">Cancelled</option>
                                </select>

                                <button
                                    className={`today-btn ${selectedDate === today ? "active" : ""}`}
                                    onClick={() => {
                                        if (selectedDate === today) {
                                            setSelectedDate("");
                                        } else {
                                            setSelectedDate(today);
                                        }
                                    }}
                                    title={selectedDate === today ? "Click to clear Today filter" : "Filter today's appointments"}
                                >
                                    <i className="bi bi-calendar-check"></i>
                                    Today
                                </button>

                                <input
                                    type="date"
                                    value={selectedDate}
                                    onChange={(e) => setSelectedDate(e.target.value)}
                                    className="appointment-filter"
                                    title="Filter by specific appointment date"
                                />
                            </div>

                        </div>

                        {/* Summary Cards */}
                        <div className="appointment-summary">
                            <div className="summary-card today">
                                <div className="summary-icon">
                                    <i className="bi bi-calendar-day-fill"></i>
                                </div>
                                <div>
                                    <h5>Today's</h5>
                                    <h2 className="text-primary">{todayCount}</h2>
                                </div>
                            </div>

                            <div className="summary-card upcoming">
                                <div className="summary-icon">
                                    <i className="bi bi-calendar2-week-fill"></i>
                                </div>
                                <div>
                                    <h5>Upcoming</h5>
                                    <h2 className="text-warning">{upcomingCount}</h2>
                                </div>
                            </div>

                            <div className="summary-card completed">
                                <div className="summary-icon">
                                    <i className="bi bi-check-circle-fill"></i>
                                </div>
                                <div>
                                    <h5>Completed</h5>
                                    <h2 className="text-success">{completedCount}</h2>
                                </div>
                            </div>

                            <div className="summary-card cancelled">
                                <div className="summary-icon">
                                    <i className="bi bi-x-circle-fill"></i>
                                </div>
                                <div>
                                    <h5>Cancelled</h5>
                                    <h2 className="text-danger">{cancelledCount}</h2>
                                </div>
                            </div>
                        </div>

                        {/* Appointment Table */}
                        <div className="appointment-table-card">
                            <p className="text-muted text-xs text-right mb-2">
                                <b>Total:</b> {filteredPatients.length}
                            </p>

                            <div className="table-responsive">
                                <table className="dashboard-table">
                                    <thead>
                                        <tr>
                                            <th className="appointment-sl text-center">Sl.</th>
                                            <th className="appointment-id text-center">Appointment ID</th>
                                            <th className="appointment-date text-center">Date</th>
                                            <th className="appointment-customer text-center">Customer</th>
                                            <th className="appointment-doctor text-center">Doctor</th>
                                            <th className="appointment-status text-center">Status</th>
                                            <th className="appointment-action text-center">Action</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {loading ? (
                                            <tr>
                                                <td colSpan="7" className="text-center py-5">
                                                    <div className="flex justify-center items-center gap-2">
                                                        <div
                                                            className="spinner-border spinner-border-sm text-success"
                                                            role="status"
                                                        ></div>
                                                        <span>Loading appointments...</span>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : filteredPatients.length > 0 ? (
                                            filteredPatients.map((appointment, index) => (
                                                <tr key={appointment.patientCode}>
                                                    <td className="appointment-sl text-center">
                                                        {index + 1}
                                                    </td>
                                                    
                                                    <td className="appointment-id">{appointment.patientCode}</td>

                                                    <td className="appointment-date">{appointment.appointmentDate}</td>

                                                    <td className="appointment-customer">{appointment.patientName}</td>

                                                    <td className="appointment-doctor">{appointment.doctor}</td>

                                                    <td className="appointment-status text-center">
                                                        <span className={`status-badge ${(appointment.status || "Pending").toLowerCase()}`}>
                                                            {appointment.status || "Pending"}
                                                        </span>
                                                    </td>

                                                    <td className="appointment-action text-center">
                                                        <div className="action-group">
                                                            <button
                                                                className="action-btn view"
                                                                onClick={() => {
                                                                    setSelectedPatient(appointment);
                                                                    setEditMode(false);
                                                                    setShowAppointmentForm(true);
                                                                }}
                                                            >
                                                                <i className="bi bi-eye-fill"></i>
                                                            </button>
                                                            
                                                            <button
                                                                className="action-btn edit"
                                                                onClick={() => {
                                                                    setSelectedPatient(appointment);
                                                                    setEditMode(true);
                                                                    setShowAppointmentForm(true);
                                                                }}
                                                            >
                                                                <i className="bi bi-pencil-fill"></i>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr>
                                                <td colSpan="7" className="empty-state">
                                                    <i className="bi bi-calendar-x"></i>
                                                    <h5>No appointments found</h5>
                                                    <p>
                                                        Click "New Appointment" to create your first appointment.
                                                    </p>
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Export Popup */}
                        {showExportPopup && (
                            <div className="customer-export-modal-overlay" onClick={() => setShowExportPopup(false)}>
                                <div className="customer-export-modal" onClick={(e) => e.stopPropagation()}>
                                    <div className="export-header">
                                        <h5>Export Appointments</h5>
                                        <button
                                            className="close-btn"
                                            onClick={() => setShowExportPopup(false)}
                                        >
                                            <i className="bi bi-x-lg"></i>
                                        </button>
                                    </div>
                                    <p>Select export format</p>
                                    <div className="export-options">
                                        <button
                                            className="export-option excel"
                                            onClick={exportToExcel}
                                        >
                                            <i className="bi bi-file-earmark-excel-fill"></i>
                                            Excel (.xlsx)
                                        </button>
                                        <button
                                            className="export-option csv"
                                            onClick={exportToCSV}
                                        >
                                            <i className="bi bi-filetype-csv"></i>
                                            CSV (.csv)
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        </>
                    )}

                    {isAdmin && (
                        <AddDoctor
                            show={showDoctorPopup}
                            onClose={() => setShowDoctorPopup(false)}
                            // onSave={handleAddDoctor}
                        />
                    )}
                </main>

            </div>
        </div>
    );
}