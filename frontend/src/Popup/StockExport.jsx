export default function StockExport({
	show,
	onClose,
	fromDate,
	setFromDate,
	toDate,
	setToDate,
	dataType,
	setDataType,
	exportPreview,
	onExportPDF,
	onExportExcel,
}) {
	if (!show) return null;

	const eligibleExportCount = exportPreview.rows?.length || 0;

	return (
		<div className="export-modal-backdrop" onClick={onClose}>
			<div
				className="export-modal"
				role="dialog"
				aria-modal="true"
				aria-labelledby="stock-export-title"
				onClick={(event) => event.stopPropagation()}
			>
				<div className="export-modal-header">
					<h3 id="stock-export-title">
						<i className="bi bi-box-arrow-up-right" aria-hidden="true"></i>
						Export Stock Report
					</h3>
					<button
						type="button"
						className="close-btn"
						onClick={onClose}
						aria-label="Close export modal"
					>
						<i className="bi bi-x-lg" aria-hidden="true"></i>
					</button>
				</div>

				<div className="export-modal-body">
					<div className="export-date-grid">
						<label className="export-field">
							<span>From date</span>
							<input
								type="date"
								value={fromDate}
								onChange={(event) => setFromDate(event.target.value)}
								required
							/>
						</label>
						<label className="export-field">
							<span>Up to date</span>
							<input
								type="date"
								value={toDate}
								onChange={(event) => setToDate(event.target.value)}
								required
							/>
						</label>
					</div>

					<label className="export-field export-data-type">
						<span>Download data</span>
						<select value={dataType} onChange={(event) => setDataType(event.target.value)}>
							<option value="quantity">Quantity-wise</option>
							<option value="batch">Batch-wise</option>
							<option value="mrp">MRP-wise</option>
							<option value="sales">Sales-wise</option>
							<option value="full">Full details</option>
						</select>
					</label>

					<div className="export-info-box">
						<i className="bi bi-info-circle-fill text-xl" aria-hidden="true"></i>
						<div>
							<strong>
								{exportPreview.error
									? "Check the selected date range"
									: `${eligibleExportCount} ${exportPreview.label || "records"} to export`}
							</strong>
							<p className="m-0 text-xs text-emerald-800">
								{exportPreview.error ||
									(dataType === "sales"
										? "Sales are filtered by invoice date."
										: dataType === "quantity" || dataType === "full"
											? "Movement totals use purchases, sales, and processed returns in this date range; current stock is the latest inventory snapshot."
											: "This report shows the latest inventory snapshot; the date range does not filter current batch or MRP values.")}
							</p>
						</div>
					</div>

					<div className="export-options-grid">
						<div className="export-card pdf">
							<button type="button" className="export-card-btn" onClick={onExportPDF}>
								<i className="bi bi-file-earmark-pdf-fill me-1" aria-hidden="true"></i>
								Export PDF
							</button>
						</div>

						<div className="export-card excel">
							<button type="button" className="export-card-btn" onClick={onExportExcel}>
								<i className="bi bi-file-earmark-excel-fill me-1" aria-hidden="true"></i>
								Export Excel
							</button>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
