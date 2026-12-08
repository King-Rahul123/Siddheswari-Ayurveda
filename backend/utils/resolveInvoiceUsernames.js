const Staff = require("../models/Staff");

const objectIdPattern = /^[a-f\d]{24}$/i;

const resolveInvoiceUsernames = async (invoices) => {
  const records = invoices.map((invoice) =>
    typeof invoice.toObject === "function" ? invoice.toObject() : invoice
  );
  const objectIds = new Set();

  for (const invoice of records) {
    const userIds = [
      invoice.updatedBy,
      ...(Array.isArray(invoice.updatedByHistory) ? invoice.updatedByHistory : [])
    ];

    for (const userId of userIds) {
      if (typeof userId === "string" && objectIdPattern.test(userId)) {
        objectIds.add(userId);
      }
    }
  }

  if (objectIds.size === 0) return records;

  const staff = await Staff.find({ _id: { $in: [...objectIds] } })
    .select("_id username")
    .lean();
  const usernameByObjectId = new Map(
    staff.map((user) => [String(user._id), user.username])
  );
  const resolveUserId = (userId) => {
    if (typeof userId !== "string" || !objectIdPattern.test(userId)) {
      return userId;
    }

    return usernameByObjectId.get(userId) || "Unknown user";
  };

  return records.map((invoice) => {
    const history = Array.isArray(invoice.updatedByHistory)
      ? invoice.updatedByHistory
      : [];

    return {
      ...invoice,
      updatedBy: resolveUserId(invoice.updatedBy),
      updatedByHistory: history.map(resolveUserId)
    };
  });
};

module.exports = resolveInvoiceUsernames;
