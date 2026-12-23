import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-toastify";
import { changePassword } from "../services/authService";
import { apiFetch } from "../api/apiClient";
import "../CSS/Settings.css";

const settingsSections = [
	{ id: "profile", label: "My profile", icon: "bi-person-circle" },
	{ id: "firm", label: "Firm details", icon: "bi-building" },
	{ id: "security", label: "Security", icon: "bi-shield-lock" },
	{ id: "data", label: "Database", icon: "bi-database" },
];

const emptyFirmDetails = {
	firmName: "",
	address: "",
	gstNumber: "",
	foodLicenseNumber: "",
	foodLicenseImage: "",
	tradeLicenseNumber: "",
	tradeLicenseImage: "",
	firmImage: "",
};

const showSettingsError = (message) => toast.error(message, { position: "top-center" });

function SettingsImageField({ title, preview, selectedFile, onChange, onRemove, disabled }) {
	return (
		<div className="settings-firm-image-card">
			<div className="settings-firm-image-preview">
				{preview ? (
					<img src={preview} alt={title} />
				) : (
					<i className="bi bi-image" aria-hidden="true"></i>
				)}
			</div>
			<div className="settings-firm-image-copy">
				<strong>{title}</strong>
				<p>Upload a JPEG, PNG, or WebP image up to 2 MB.</p>
				<label className="settings-secondary-btn settings-image-upload">
					<i className="bi bi-upload" aria-hidden="true"></i>
					{selectedFile ? "Choose another image" : "Choose image"}
					<input
						type="file"
						accept="image/jpeg,image/png,image/webp"
						onChange={onChange}
						disabled={disabled}
					/>
				</label>
				{(preview || selectedFile) && (
					<button
						type="button"
						className="settings-image-remove"
						onClick={onRemove}
						disabled={disabled}
						aria-label={`Remove ${title.toLowerCase()}`}
					><i className="bi bi-trash"></i>
					</button>
				)}
			</div>
		</div>
	);
}

export default function Settings({ show, onClose }) {
	const [activeSection, setActiveSection] = useState("profile");
	const [firmDetails, setFirmDetails] = useState(emptyFirmDetails);
	const [imageFiles, setImageFiles] = useState({});
	const [imagePreviews, setImagePreviews] = useState({});
	const [imagesToRemove, setImagesToRemove] = useState({});
	const [loadingFirmDetails, setLoadingFirmDetails] = useState(true);
	const [savingFirmDetails, setSavingFirmDetails] = useState(false);
	const [passwordForm, setPasswordForm] = useState({
		currentPassword: "",
		newPassword: "",
		confirmPassword: "",
	});
	const [savingPassword, setSavingPassword] = useState(false);
	const [backupFile, setBackupFile] = useState(null);
	const [importMode, setImportMode] = useState("merge");
	const [backupReady, setBackupReady] = useState(false);
	const [backupAcknowledged, setBackupAcknowledged] = useState(false);
	const [replaceAcknowledged, setReplaceAcknowledged] = useState(false);
	const [downloadingBackup, setDownloadingBackup] = useState(false);
	const [copyingBackup, setCopyingBackup] = useState(false);
	const [importingBackup, setImportingBackup] = useState(false);
	const [importComplete, setImportComplete] = useState(false);
	const [importedRecordCount, setImportedRecordCount] = useState(0);
	const importLocked = copyingBackup || importingBackup || importComplete;

	let loggedInUser = null;
	try {
		loggedInUser = JSON.parse(localStorage.getItem("loggedInUser") || "null");
	} catch {
		loggedInUser = null;
	}

	useEffect(() => {
		if (!show) return undefined;

		const handleKeyDown = (event) => {
			if (event.key === "Escape" && !importLocked) onClose();
		};

		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [show, onClose, importLocked]);

	useEffect(() => {
		if (!show || !loadingFirmDetails) return undefined;
		let active = true;
		apiFetch("/settings/firm")
			.then(async (response) => {
				const result = await response.json();
				if (!response.ok) {
					throw new Error(result.message || "Failed to load firm details");
				}
				if (active) {
					setFirmDetails({ ...emptyFirmDetails, ...result });
					setImagePreviews({
						firmImage: result.firmImage || "",
						foodLicenseImage: result.foodLicenseImage || "",
						tradeLicenseImage: result.tradeLicenseImage || "",
					});
				}
			})
			.catch((error) => {
				console.error("Firm details load error:", error);
				if (active) showSettingsError(error.message || "Failed to load firm details");
			})
			.finally(() => {
				if (active) setLoadingFirmDetails(false);
			});
		return () => {
			active = false;
		};
	}, [show, loadingFirmDetails]);

	if (!show) return null;

	const updatePasswordField = (event) => {
		const { name, value } = event.target;
		setPasswordForm((form) => ({ ...form, [name]: value }));
	};

	const updateFirmField = (event) => {
		const { name, value } = event.target;
		setFirmDetails((details) => ({ ...details, [name]: value }));
	};

	const handleImageChange = (event, imageField) => {
		const file = event.target.files?.[0] || null;
		if (!file) return;
		if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
			showSettingsError("Choose a JPEG, PNG, or WebP image");
			event.target.value = "";
			return;
		}
		if (file.size > 2 * 1024 * 1024) {
			showSettingsError("Each image must be 2 MB or smaller");
			event.target.value = "";
			return;
		}

		setImageFiles((files) => ({ ...files, [imageField]: file }));
		setImagesToRemove((images) => ({ ...images, [imageField]: false }));
		event.target.value = "";
		const reader = new FileReader();
		reader.onload = () =>
			setImagePreviews((previews) => ({
				...previews,
				[imageField]: String(reader.result || ""),
			}));
		reader.onerror = () => showSettingsError("Unable to preview the selected image");
		reader.readAsDataURL(file);
	};

	const removeImage = (imageField) => {
		setImageFiles((files) => ({ ...files, [imageField]: null }));
		setImagesToRemove((images) => ({ ...images, [imageField]: true }));
		setImagePreviews((previews) => ({ ...previews, [imageField]: "" }));
	};

	const handleFirmDetailsSubmit = async (event) => {
		event.preventDefault();
		setSavingFirmDetails(true);
		try {
			const formData = new FormData();
			["firmName", "address", "gstNumber", "foodLicenseNumber", "tradeLicenseNumber"]
				.forEach((field) => formData.append(field, firmDetails[field] || ""));
			Object.entries(imageFiles).forEach(([field, file]) => {
				if (file) formData.append(field, file);
			});
			Object.entries(imagesToRemove).forEach(([field, shouldRemove]) => {
				if (shouldRemove) {
					const removeField = `remove${field[0].toUpperCase()}${field.slice(1)}`;
					formData.append(removeField, "true");
				}
			});

			const response = await apiFetch("/settings/firm", {
				method: "PUT",
				body: formData,
			});
			const result = await response.json();
			if (!response.ok) {
				throw new Error(result.message || "Failed to save firm details");
			}

			setFirmDetails({ ...emptyFirmDetails, ...result });
			setImagePreviews({
				firmImage: result.firmImage || "",
				foodLicenseImage: result.foodLicenseImage || "",
				tradeLicenseImage: result.tradeLicenseImage || "",
			});
			setImageFiles({});
			setImagesToRemove({});
			toast.success("Firm details saved");
		} catch (error) {
			console.error("Firm details save error:", error);
			showSettingsError(error.message || "Failed to save firm details");
		} finally {
			setSavingFirmDetails(false);
		}
	};

	const handlePasswordSubmit = async (event) => {
		event.preventDefault();

		if (passwordForm.newPassword !== passwordForm.confirmPassword) {
			showSettingsError("New password and confirmation do not match");
			return;
		}

		if (!loggedInUser?.username) {
			showSettingsError("Unable to identify the signed-in account");
			return;
		}

		setSavingPassword(true);
		try {
			await changePassword(
				loggedInUser.username,
				passwordForm.currentPassword,
				passwordForm.newPassword,
			);
			setPasswordForm({
				currentPassword: "",
				newPassword: "",
				confirmPassword: "",
			});
			toast.success("Password changed successfully");
			onClose();
		} catch (error) {
			showSettingsError(error.message || "Failed to change password");
		} finally {
			setSavingPassword(false);
		}
	};

	const downloadCurrentBackup = async ({ closeOnSuccess = true } = {}) => {
		setDownloadingBackup(true);
		try {
			const response = await apiFetch("/database/export");
			if (!response.ok) {
				const error = await response.json();
				throw new Error(error.message || "Failed to download database backup");
			}

			const backupBlob = await response.blob();
			const downloadUrl = URL.createObjectURL(backupBlob);
			const downloadLink = document.createElement("a");
			downloadLink.href = downloadUrl;
			downloadLink.download =
				response.headers
					.get("Content-Disposition")
					?.match(/filename="([^"]+)"/)?.[1] || "siddheswari-database-backup.json";
			document.body.appendChild(downloadLink);
			downloadLink.click();
			downloadLink.remove();
			window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
			toast.success("Database backup downloaded");
			if (closeOnSuccess) onClose();
			return true;
		} catch (error) {
			showSettingsError(error.message || "Failed to download database backup");
			return false;
		} finally {
			setDownloadingBackup(false);
		}
	};

	const handleBackupToSecondary = async () => {
		const confirmed = window.confirm(
			"This will replace all application records on port 27018 with the current data from port 27017. Continue?",
		);
		if (!confirmed) return;

		setCopyingBackup(true);
		try {
			const response = await apiFetch("/database/copy-to-backup", {
				method: "POST",
				body: JSON.stringify({ confirmReplace: true }),
			});
			const result = await response.json();
			if (!response.ok) {
				throw new Error(result.message || "Failed to copy database to port 27018");
			}

			const copiedRecordCount = Object.values(result.counts || {}).reduce(
				(total, count) => total + count,
				0,
			);
			toast.success(
				`Backup to port 27018 completed: ${copiedRecordCount.toLocaleString()} records copied`,
			);
		} catch (error) {
			showSettingsError(error.message || "Failed to copy database to port 27018");
		} finally {
			setCopyingBackup(false);
		}
	};

	const handleBackupFileChange = (event) => {
		const file = event.target.files?.[0] || null;
		setBackupFile(file);
		setBackupReady(false);
		setBackupAcknowledged(false);
		setReplaceAcknowledged(false);
	};

	const handleImportModeChange = (event) => {
		setImportMode(event.target.value);
		setBackupReady(false);
		setBackupAcknowledged(false);
		setReplaceAcknowledged(false);
	};

	const handleDatabaseImport = async () => {
		if (!backupFile) {
			showSettingsError("Choose a database backup JSON file first");
			return;
		}
		if (backupFile.size > 200 * 1024 * 1024) {
			showSettingsError("Backup file must be 200 MB or smaller");
			return;
		}

		if (importMode === "replace_with_backup" && !backupReady) {
			const downloaded = await downloadCurrentBackup({ closeOnSuccess: false });
			if (downloaded) setBackupReady(true);
			return;
		}
		if (importMode === "replace_with_backup" && !backupAcknowledged) {
			toast.warning("Confirm that you have saved the current database backup", {
				position: "top-center",
			});
			return;
		}
		if (importMode !== "merge" && !replaceAcknowledged) {
			toast.warning("Confirm that you want to replace all existing database data", {
				position: "top-center",
			});
			return;
		}

		setImportingBackup(true);
		try {
			const formData = new FormData();
			formData.append("backup", backupFile);
			formData.append("mode", importMode);

			const response = await apiFetch("/database/import", {
				method: "POST",
				body: formData,
			});
			const result = await response.json();
			if (!response.ok) {
				throw new Error(result.message || "Failed to import database backup");
			}

			const importedCount = Object.values(result.counts || {}).reduce(
				(total, count) => total + count,
				0,
			);
			setImportedRecordCount(importedCount);
			setImportComplete(true);
			window.setTimeout(() => window.location.reload(), 3800);
		} catch (error) {
			showSettingsError(error.message || "Failed to import database backup");
		} finally {
			setImportingBackup(false);
		}
	};

	const displayName =
		loggedInUser?.fullName || loggedInUser?.name || loggedInUser?.username || "User";
	const initials = displayName
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0].toUpperCase())
		.join("");
	const importProgress = {
		merge: {
			label: "MERGE IN PROGRESS",
			title: "Bringing your records together",
			description: "Adding backup records while keeping destination-only data.",
		},
		replace_with_backup: {
			label: "SAFE REPLACEMENT",
			title: "Restoring from your backup",
			description: "Replacing the current records with the selected backup.",
		},
		replace: {
			label: "DATABASE REPLACEMENT",
			title: "Building your new database",
			description: "Replacing all existing records with the selected backup.",
		},
	}[importMode];
	const importProgressClass = `settings-import-progress--${importMode}`;

	return (
		<>
		<div
			className="settings-backdrop"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget && !importLocked) onClose();
			}}
		>
			<section
				className="settings-dialog"
				role="dialog"
				aria-modal="true"
				aria-labelledby="settings-title"
				aria-busy={importLocked}
			>
				<header className="settings-header">
					<div className="settings-heading">
						<div className="settings-heading-icon">
							<i className="bi bi-gear-wide-connected" aria-hidden="true"></i>
						</div>
						<div>
							<p className="settings-eyebrow">SIDDHESWARI AYURVEDA</p>
							<h2 id="settings-title">Settings</h2>
						</div>
					</div>
					<button
						type="button"
						className="settings-close"
						onClick={onClose}
						disabled={importLocked}
						aria-label="Close settings"
					>
						<i className="bi bi-x-lg" aria-hidden="true"></i>
					</button>
				</header>

				<div className="settings-layout">
					<nav className="settings-nav" aria-label="Settings sections">
						<p className="settings-nav-label">
							{activeSection === "data"
								? "DATA MANAGEMENT"
								: activeSection === "firm"
									? "BUSINESS"
									: "ACCOUNT"}
						</p>
						{settingsSections.map((section) => (
							<button
								key={section.id}
								type="button"
								className={`settings-nav-item ${
									activeSection === section.id ? "active" : ""
								}`}
								onClick={() => setActiveSection(section.id)}
								aria-current={activeSection === section.id ? "page" : undefined}
							>
								<i className={`bi ${section.icon}`} aria-hidden="true"></i>
								<span>{section.label}</span>
								{activeSection === section.id && (
									<i className="bi bi-chevron-right settings-nav-chevron" aria-hidden="true"></i>
								)}
							</button>
						))}
						<div className="settings-help-card">
							<i className="bi bi-heart-pulse" aria-hidden="true"></i>
							<p>Care for your account, just as you care for your community.</p>
						</div>
					</nav>

					<main className="settings-content">
						{activeSection === "profile" ? (
							<>
								<div className="settings-section-heading">
									<div>
										<p className="settings-kicker">ACCOUNT DETAILS</p>
										<h3>My profile</h3>
										<p className="settings-subtitle">
											Your signed-in account information.
										</p>
									</div>
									<span className="settings-status">
										<i className="bi bi-check-circle-fill" aria-hidden="true"></i>
										Active
									</span>
								</div>

								<div className="settings-profile-card">
									<div className="settings-avatar" aria-hidden="true">
										{initials}
									</div>
									<div>
										<h4>{displayName}</h4>
										<p>{loggedInUser?.email || "No email address provided"}</p>
									</div>
								</div>

								<div className="settings-details-grid">
									<div className="settings-detail">
										<span>Username</span>
										<strong>{loggedInUser?.username || "—"}</strong>
									</div>
									<div className="settings-detail">
										<span>Role</span>
										<strong className="settings-role">
											<i className="bi bi-shield-check" aria-hidden="true"></i>
											{loggedInUser?.role || "User"}
										</strong>
									</div>
									<div className="settings-detail">
										<span>Phone</span>
										<strong>{loggedInUser?.phone || "—"}</strong>
									</div>
									<div className="settings-detail">
										<span>Email address</span>
										<strong>{loggedInUser?.email || "—"}</strong>
									</div>
								</div>

								<div className="settings-info-note">
									<i className="bi bi-info-circle" aria-hidden="true"></i>
									<span>
										Profile details are managed by your administrator. Visit Security
										to update your password.
									</span>
								</div>
							</>
						) : activeSection === "firm" ? (
							<>
								<div className="settings-section-heading">
									<div>
										<p className="settings-kicker">BUSINESS INFORMATION</p>
										<h3>Firm details</h3>
										<p className="settings-subtitle">
											Manage your firm identity and registration details.
										</p>
									</div>
									<div className="settings-security-icon">
										<i className="bi bi-building" aria-hidden="true"></i>
									</div>
								</div>

								<form className="settings-firm-form" onSubmit={handleFirmDetailsSubmit}>
									<div className="flex gap-2 f">
										<SettingsImageField
											title="Firm picture"
											preview={imagePreviews.firmImage}
											selectedFile={imageFiles.firmImage}
											onChange={(event) => handleImageChange(event, "firmImage")}
											onRemove={() => removeImage("firmImage")}
											disabled={savingFirmDetails}
										/>
										<SettingsImageField
											title="Food licence image"
											preview={imagePreviews.foodLicenseImage}
											selectedFile={imageFiles.foodLicenseImage}
											onChange={(event) => handleImageChange(event, "foodLicenseImage")}
											onRemove={() => removeImage("foodLicenseImage")}
											disabled={savingFirmDetails}
										/>
										<SettingsImageField
											title="Trade licence image"
											preview={imagePreviews.tradeLicenseImage}
											selectedFile={imageFiles.tradeLicenseImage}
											onChange={(event) => handleImageChange(event, "tradeLicenseImage")}
											onRemove={() => removeImage("tradeLicenseImage")}
											disabled={savingFirmDetails}
										/>
									</div>

									<div className="settings-firm-fields">
										<label className="settings-field">
											<span>Firm name</span>
											<div className="settings-input-wrap">
												<i className="bi bi-building" aria-hidden="true"></i>
												<input
													name="firmName"
													value={firmDetails.firmName}
													onChange={updateFirmField}
													placeholder="Enter firm name"
												/>
											</div>
										</label>
										<label className="settings-field">
											<span>GST number</span>
											<div className="settings-input-wrap">
												<i className="bi bi-receipt" aria-hidden="true"></i>
												<input
													name="gstNumber"
													value={firmDetails.gstNumber}
													onChange={updateFirmField}
													placeholder="Enter GST number"
												/>
											</div>
										</label>
										<label className="settings-field">
											<span>Food licence number</span>
											<div className="settings-input-wrap">
												<i className="bi bi-patch-check" aria-hidden="true"></i>
												<input
													name="foodLicenseNumber"
													value={firmDetails.foodLicenseNumber}
													onChange={updateFirmField}
													placeholder="Enter food licence number"
												/>
											</div>
										</label>
										<label className="settings-field">
											<span>Trade licence number</span>
											<div className="settings-input-wrap">
												<i className="bi bi-file-earmark-text" aria-hidden="true"></i>
												<input
													name="tradeLicenseNumber"
													value={firmDetails.tradeLicenseNumber}
													onChange={updateFirmField}
													placeholder="Enter trade licence number"
												/>
											</div>
										</label>
										<label className="settings-field settings-firm-address">
											<span>Firm address</span>
											<div className="settings-input-wrap">
												<i className="bi bi-geo-alt" aria-hidden="true"></i>
												<input
													name="address"
													value={firmDetails.address}
													onChange={updateFirmField}
													placeholder="Enter firm address"
												/>
											</div>
										</label>
									</div>

									<div className="settings-form-actions">
										<button
											type="submit"
											className="settings-primary-btn"
											disabled={savingFirmDetails || loadingFirmDetails}
										>
											<i className="bi bi-check2-circle" aria-hidden="true"></i>
											{loadingFirmDetails
												? "Loading..."
												: savingFirmDetails
													? "Saving..."
													: "Save firm details"}
										</button>
									</div>
								</form>
							</>
						) : activeSection === "security" ? (
							<>
								<div className="settings-section-heading">
									<div>
										<p className="settings-kicker">KEEP YOUR ACCOUNT SAFE</p>
										<h3>Security</h3>
										<p className="settings-subtitle">
											Choose a strong password that you don’t use elsewhere.
										</p>
									</div>
									<div className="settings-security-icon">
										<i className="bi bi-shield-lock" aria-hidden="true"></i>
									</div>
								</div>

								<form className="settings-password-form" onSubmit={handlePasswordSubmit}>
									<label className="settings-field">
										<span>Current password</span>
										<div className="settings-input-wrap">
											<i className="bi bi-lock" aria-hidden="true"></i>
											<input
												type="password"
												name="currentPassword"
												autoComplete="current-password"
												value={passwordForm.currentPassword}
												onChange={updatePasswordField}
												placeholder="Enter current password"
												required
											/>
										</div>
									</label>

									<label className="settings-field">
										<span>New password</span>
										<div className="settings-input-wrap">
											<i className="bi bi-key" aria-hidden="true"></i>
											<input
												type="password"
												name="newPassword"
												autoComplete="new-password"
												value={passwordForm.newPassword}
												onChange={updatePasswordField}
												placeholder="Enter new password"
												required
											/>
										</div>
									</label>

									<label className="settings-field">
										<span>Confirm new password</span>
										<div className="settings-input-wrap">
											<i className="bi bi-key-fill" aria-hidden="true"></i>
											<input
												type="password"
												name="confirmPassword"
												autoComplete="new-password"
												value={passwordForm.confirmPassword}
												onChange={updatePasswordField}
												placeholder="Re-enter new password"
												required
											/>
										</div>
									</label>

									<div className="settings-password-hint">
										<i className="bi bi-lightbulb" aria-hidden="true"></i>
										<span>Use a unique password that is difficult to guess.</span>
									</div>

									<div className="settings-form-actions">
										<button
											type="button"
											className="settings-secondary-btn"
											onClick={() =>
												setPasswordForm({
													currentPassword: "",
													newPassword: "",
													confirmPassword: "",
												})
											}
										>
											Clear
										</button>
										<button
											type="submit"
											className="settings-primary-btn"
											disabled={savingPassword}
										>
											<i className="bi bi-shield-check" aria-hidden="true"></i>
											{savingPassword ? "Updating..." : "Update password"}
										</button>
									</div>
								</form>
							</>
						) : (
							<>
								<div className="settings-section-heading">
									<div>
										<p className="settings-kicker">BACKUP & RESTORE</p>
										<h3>Database</h3>
										<p className="settings-subtitle">
											Move your application records to another database.
										</p>
									</div>
									<div className="settings-security-icon">
										<i className="bi bi-database-down" aria-hidden="true"></i>
									</div>
								</div>

								<div className="settings-backup-warning">
									<i className="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>
									<div>
										<strong>Keep backup files private</strong>
										<p>
											Backups contain staff password hashes and business records.
											Remedy image files stored outside the database are not included.
										</p>
									</div>
								</div>

								<div className="settings-export-card">
									<div className="settings-export-copy">
										<div className="settings-export-icon">
											<i className="bi bi-database-up" aria-hidden="true"></i>
										</div>
										<div>
											<strong>Copy main database to port 27018</strong>
											<p>Replace the backup database records with the current data from port 27017.</p>
										</div>
									</div>
									<button
										type="button"
										className="settings-primary-btn"
										onClick={handleBackupToSecondary}
										disabled={copyingBackup || downloadingBackup || importingBackup}
									>
										<i
											className={`bi ${copyingBackup ? "bi-arrow-repeat" : "bi-database-up"}`}
											aria-hidden="true"
										></i>
										{copyingBackup ? "Copying..." : "Backup to 27018"}
									</button>
								</div>

								<div className="settings-export-card">
									<div className="settings-export-copy">
										<div className="settings-export-icon">
											<i className="bi bi-download" aria-hidden="true"></i>
										</div>
										<div>
											<strong>Download a full backup</strong>
											<p>Save all application database collections as JSON.</p>
										</div>
									</div>
									<button
										type="button"
										className="settings-secondary-btn"
										onClick={downloadCurrentBackup}
										disabled={downloadingBackup || importingBackup || copyingBackup}
									>
										<i className="bi bi-download" aria-hidden="true"></i>
										{downloadingBackup ? "Preparing..." : "Download JSON"}
									</button>
								</div>

								<div className="settings-import-panel">
									<div className="settings-import-title">
										<i className="bi bi-cloud-arrow-up" aria-hidden="true"></i>
										<div>
											<strong>Upload a database backup</strong>
											<p>Select a JSON backup created by this application.</p>
										</div>
									</div>

									<label className="settings-field settings-file-field">
										<span>Backup file</span>
										<input
											type="file"
											accept=".json,application/json"
											onChange={handleBackupFileChange}
											disabled={importingBackup || downloadingBackup || copyingBackup}
										/>
									</label>

									{backupFile && (
										<div className="settings-selected-file">
											<i className="bi bi-filetype-json" aria-hidden="true"></i>
											<span>{backupFile.name}</span>
											<small>{(backupFile.size / (1024 * 1024)).toFixed(2)} MB</small>
										</div>
									)}

									<label className="settings-field settings-mode-field">
										<span>Import option</span>
										<select
											value={importMode}
											onChange={handleImportModeChange}
											disabled={importingBackup || downloadingBackup || copyingBackup}
										>
											<option value="merge">Merge backup with existing data</option>
											<option value="replace_with_backup">
												Back up existing data, delete it, then upload new data
											</option>
											<option value="replace">
												Delete existing data, then upload new data (no backup)
											</option>
										</select>
									</label>

									<div className={`settings-import-note ${
										importMode !== "merge" ? "danger" : ""
									}`}>
										<i
											className={`bi ${
												importMode !== "merge"
													? "bi-exclamation-triangle"
													: "bi-info-circle"
											}`}
											aria-hidden="true"
										></i>
										<span>
											{importMode === "merge"
												? "Matching records are updated; records that are only in the destination are kept."
												: importMode === "replace_with_backup"
													? "The current database will download first. Confirm you have saved it before replacing existing data."
													: "All existing app records will be replaced. No downloadable backup will be made."}
										</span>
									</div>

									{backupReady && importMode === "replace_with_backup" && (
										<label className="settings-confirm-check">
											<input
												type="checkbox"
												checked={backupAcknowledged}
												onChange={(event) =>
													setBackupAcknowledged(event.target.checked)
												}
											/>
											<span>I have saved the current database backup.</span>
										</label>
									)}

									{importMode === "replace" && (
										<label className="settings-confirm-check settings-danger-check">
											<input
												type="checkbox"
												checked={replaceAcknowledged}
												onChange={(event) =>
													setReplaceAcknowledged(event.target.checked)
												}
											/>
											<span>
												I understand this deletes existing destination records without making a backup.
											</span>
										</label>
									)}

									{importMode === "replace_with_backup" && backupReady && (
										<label className="settings-confirm-check settings-danger-check">
											<input
												type="checkbox"
												checked={replaceAcknowledged}
												onChange={(event) =>
													setReplaceAcknowledged(event.target.checked)
												}
											/>
											<span>
												I understand this deletes existing destination records before uploading.
											</span>
										</label>
									)}

									<div className="settings-import-actions">
										<button
											type="button"
											className="settings-primary-btn"
											onClick={handleDatabaseImport}
											disabled={
												importingBackup ||
												downloadingBackup ||
												copyingBackup ||
												(importMode === "replace" && !replaceAcknowledged) ||
												(importMode === "replace_with_backup" &&
													backupReady &&
													(!backupAcknowledged || !replaceAcknowledged))
											}
										>
											<i
												className={`bi ${
													importMode === "replace_with_backup" && !backupReady
														? "bi-download"
														: "bi-cloud-arrow-up"
												}`}
												aria-hidden="true"
											></i>
											{importingBackup
												? "Importing..."
												: importMode === "replace_with_backup" && !backupReady
													? "Download backup first"
													: "Import database"}
										</button>
									</div>
								</div>
							</>
						)}
					</main>
				</div>
				{importingBackup && (
					<div className="settings-import-overlay" role="status" aria-live="polite">
						<div className={`settings-import-progress ${importProgressClass}`}>
							<div
								className={`settings-import-animation settings-import-animation--${importMode}`}
								aria-hidden="true"
							>
								{importMode === "merge" ? (
									<>
										<span className="settings-import-merge-source">
											<i className="bi bi-database"></i>
										</span>
										<i className="bi bi-arrow-left-right settings-import-merge-arrow"></i>
										<span className="settings-import-merge-target">
											<i className="bi bi-database"></i>
										</span>
									</>
								) : importMode === "replace_with_backup" ? (
									<>
										<span className="settings-import-backup-orbit"></span>
										<span className="settings-import-backup-shield">
											<i className="bi bi-shield-check"></i>
										</span>
										<span className="settings-import-backup-database">
											<i className="bi bi-database"></i>
										</span>
									</>
								) : (
									<>
										<span className="settings-import-replace-ring">
											<i className="bi bi-arrow-repeat"></i>
										</span>
										<span className="settings-import-replace-database">
											<i className="bi bi-database"></i>
										</span>
										<span className="settings-import-replace-sweep"></span>
									</>
								)}
							</div>
							<span className="settings-import-progress-label">{importProgress.label}</span>
							<h3>{importProgress.title}</h3>
							<p>{importProgress.description}</p>
							<div className="settings-import-progress-track" aria-hidden="true">
								<span></span>
							</div>
							<div className="settings-import-progress-file">
								<i className="bi bi-filetype-json" aria-hidden="true"></i>
								<span>{backupFile?.name}</span>
							</div>
							<small>Keep this window open while your data is imported.</small>
						</div>
					</div>
				)}
			</section>
		</div>
		{importComplete &&
			createPortal(
				<div className="settings-restart-screen" role="status" aria-live="polite">
					<div className="settings-restart-confetti" aria-hidden="true">
						{Array.from({ length: 20 }, (_, index) => (
							<span
								key={index}
								style={{
									left: `${(index * 37 + 7) % 100}%`,
									animationDelay: `${-((index % 9) * 0.37)}s`,
									animationDuration: `${3 + (index % 5) * 0.28}s`,
								}}
							></span>
						))}
					</div>
					<div className="settings-restart-content">
						<div className="settings-restart-animation" aria-hidden="true">
							<span className="settings-restart-orbit">
								<i className="bi bi-arrow-repeat"></i>
							</span>
							<span className="settings-restart-check">
								<i className="bi bi-check-lg"></i>
							</span>
						</div>
						<span className="settings-restart-brand">SIDDHESWARI AYURVEDA</span>
						<p className="settings-restart-label">DATABASE IMPORT COMPLETE</p>
						<h1>Your data is ready</h1>
						<p className="settings-restart-copy">
							{importedRecordCount.toLocaleString()} records imported successfully.
							Restarting the application to load your data.
						</p>
						<div className="settings-restart-progress" aria-hidden="true">
							<span></span>
						</div>
						<small>
							<i className="bi bi-arrow-repeat" aria-hidden="true"></i>
							Restarting the application...
						</small>
					</div>
				</div>,
				document.body,
			)}
		</>
	);
}