import React, { useState, useEffect, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  IconButton,
  CircularProgress,
  Autocomplete,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import Swal from "sweetalert2";
import { GetAllCountries2 } from "../../reducer/Countries";
import CountryCodeSelect from "../../pages/Enquiry/CountryCodeSelect";
import {
  getAllPartnerRoles,
  createPartnerRole,
  updatePartnerRole,
  deletePartnerRole,
  getPartnerPermissionsMatrix,
  savePartnerPermissions,
  getAllPartnerStaff,
  createPartnerStaff,
  updatePartnerStaff,
  updatePartnerStaffStatus,
  deletePartnerStaff,
  updateMyPartnerProfile,
} from "../../services/partnerStaffApi";
import {
  isPartnerStaff,
  hasPartnerPermission,
  canPartnerEdit,
  canPartnerDelete,
} from "../../utils/authStorage";

const extractErr = (err, fallback) =>
  err?.response?.data?.message ||
  err?.response?.data?.error ||
  err?.message ||
  fallback;

const fireTopSwal = (opts) =>
  Swal.fire({
    ...opts,
    didOpen: (el) => {
      const container = el?.closest?.(".swal2-container");
      if (container) container.style.zIndex = "2500";
      if (typeof opts?.didOpen === "function") opts.didOpen(el);
    },
  });

export default function PartnerAccessManager({
  open,
  onClose,
  moduleType = "insurance", // "insurance" | "referral"
  partnerId = "",
  partnerName = "",
  initialTab = "staff", // "staff" | "roles" | "permissions" | "profile"
  asPage = false,
}) {
  const dispatch = useDispatch();
  const { Countries } = useSelector((state) => state.Countries || {});
  const isStaffUser = isPartnerStaff();
  const canAccessStaff =
    !isStaffUser ||
    hasPartnerPermission("/Manage_Staffs") ||
    hasPartnerPermission("/staff");
  const canAccessRoles =
    !isStaffUser ||
    hasPartnerPermission("/Roles") ||
    hasPartnerPermission("/roles");
  const canAccessPermissions =
    !isStaffUser ||
    hasPartnerPermission("/Permissions") ||
    hasPartnerPermission("/permissions");
  const canAccessProfile = isStaffUser && hasPartnerPermission("/profile");
  const allowEdit = !isStaffUser || canPartnerEdit();
  const allowDelete = !isStaffUser || canPartnerDelete();

  const resolveDefaultTab = useCallback(() => {
    if (initialTab === "profile" && canAccessProfile) return "profile";
    if (initialTab === "roles" && canAccessRoles) return "roles";
    if (initialTab === "permissions" && canAccessPermissions) return "permissions";
    if (canAccessStaff) return "staff";
    if (canAccessRoles) return "roles";
    if (canAccessPermissions) return "permissions";
    if (canAccessProfile) return "profile";
    return "staff";
  }, [initialTab, canAccessStaff, canAccessRoles, canAccessPermissions, canAccessProfile]);

  const [tab, setTab] = useState(resolveDefaultTab);
  const [feedback, setFeedback] = useState(null);

  // Roles State
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [roleSaving, setRoleSaving] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [editingRoleName, setEditingRoleName] = useState("");

  // Staff State
  const [staffList, setStaffList] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffSearch, setStaffSearch] = useState("");
  const [staffRoleFilter, setStaffRoleFilter] = useState("");
  const [staffStatusFilter, setStaffStatusFilter] = useState("all");
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffForm, setStaffForm] = useState({
    name: "",
    email: "",
    phoneCode: "+91",
    phone_no: "",
    role: "",
    password: "",
    gender: "Male",
    country: "India",
    status: 1,
    canEdit: true,
    canDelete: false,
    canExport: true,
    profileImage: null,
  });

  // Permissions Matrix State
  const [availableEndpoints, setAvailableEndpoints] = useState([]);
  const [matrixRows, setMatrixRows] = useState([]);
  const [matrixLoading, setMatrixLoading] = useState(false);
  const [matrixSaving, setMatrixSaving] = useState(false);

  // My Profile State (for partner staff)
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: localStorage.getItem("name") || "",
    phoneCode: "+91",
    phone_no: localStorage.getItem("phone") || "",
    gender: "Male",
    country: "India",
    password: "",
    profileImage: null,
  });

  useEffect(() => {
    if (open) {
      setFeedback(null);
      setTab(resolveDefaultTab());
      if (!Array.isArray(Countries) || Countries.length === 0) {
        dispatch(GetAllCountries2());
      }
    }
  }, [open, resolveDefaultTab, Countries, dispatch]);

  const loadRoles = useCallback(async () => {
    if (!canAccessRoles && !canAccessStaff) return;
    setRolesLoading(true);
    try {
      const res = await getAllPartnerRoles(moduleType, partnerId);
      setRoles(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to load roles:", err);
    } finally {
      setRolesLoading(false);
    }
  }, [moduleType, partnerId, canAccessRoles, canAccessStaff]);

  const loadStaff = useCallback(async () => {
    if (!canAccessStaff) return;
    setStaffLoading(true);
    try {
      const res = await getAllPartnerStaff(
        moduleType,
        {
          search: staffSearch.trim() || undefined,
          role: staffRoleFilter || undefined,
          status: staffStatusFilter !== "all" ? staffStatusFilter : undefined,
        },
        partnerId
      );
      setStaffList(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      Swal.fire("Error", extractErr(err, "Failed to load staff"), "error");
    } finally {
      setStaffLoading(false);
    }
  }, [moduleType, partnerId, staffSearch, staffRoleFilter, staffStatusFilter, canAccessStaff]);

  const loadPermissions = useCallback(async () => {
    if (!canAccessPermissions) return;
    setMatrixLoading(true);
    try {
      const res = await getPartnerPermissionsMatrix(moduleType, partnerId);
      setAvailableEndpoints(Array.isArray(res?.availableEndpoints) ? res.availableEndpoints : []);
      setMatrixRows(Array.isArray(res?.endPoints) ? res.endPoints : []);
    } catch (err) {
      Swal.fire("Error", extractErr(err, "Failed to load permissions matrix"), "error");
    } finally {
      setMatrixLoading(false);
    }
  }, [moduleType, partnerId, canAccessPermissions]);

  useEffect(() => {
    if (!open) return;
    if (tab === "staff") {
      loadRoles();
      loadStaff();
    } else if (tab === "roles") {
      loadRoles();
    } else if (tab === "permissions") {
      loadPermissions();
    }
  }, [open, tab, loadRoles, loadStaff, loadPermissions]);

  // ---------------- ROLES HANDLERS ----------------
  const handleCreateRole = async (e) => {
    e.preventDefault();
    const trimmed = newRoleName.trim();
    if (!trimmed) {
      setFeedback({ type: "error", text: "Please enter a role name first." });
      return;
    }
    setFeedback(null);
    setRoleSaving(true);
    try {
      const res = await createPartnerRole(moduleType, trimmed, partnerId);
      setNewRoleName("");
      await loadRoles();
      const msg = res?.message || `Role "${trimmed}" created successfully.`;
      setFeedback({ type: "success", text: msg });
      fireTopSwal({ title: "Role Created", text: msg, icon: "success", timer: 1200, showConfirmButton: false });
    } catch (err) {
      const errMsg = extractErr(err, "Failed to create role");
      setFeedback({ type: "error", text: errMsg });
      fireTopSwal({ title: "Error", text: errMsg, icon: "error" });
    } finally {
      setRoleSaving(false);
    }
  };

  const handleSaveRoleRename = async (id) => {
    if (!editingRoleName.trim()) {
      setFeedback({ type: "error", text: "Role name cannot be empty." });
      return;
    }
    setFeedback(null);
    try {
      await updatePartnerRole(moduleType, id, editingRoleName.trim(), partnerId);
      setEditingRoleId(null);
      setEditingRoleName("");
      await loadRoles();
      setFeedback({ type: "success", text: "Role updated successfully." });
      fireTopSwal({ title: "Role Updated", icon: "success", timer: 1200, showConfirmButton: false });
    } catch (err) {
      const errMsg = extractErr(err, "Failed to update role");
      setFeedback({ type: "error", text: errMsg });
      fireTopSwal({ title: "Error", text: errMsg, icon: "error" });
    }
  };

  const handleDeleteRole = async (roleObj) => {
    const confirm = await fireTopSwal({
      title: "Delete Role?",
      text: `Are you sure you want to delete "${roleObj.role}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Delete",
    });
    if (!confirm.isConfirmed) return;
    setFeedback(null);
    try {
      await deletePartnerRole(moduleType, roleObj._id, partnerId);
      await loadRoles();
      setFeedback({ type: "success", text: `Role "${roleObj.role}" deleted.` });
      fireTopSwal({ title: "Role Deleted", icon: "success", timer: 1200, showConfirmButton: false });
    } catch (err) {
      const errMsg = extractErr(err, "Cannot delete role");
      setFeedback({ type: "error", text: errMsg });
      fireTopSwal({ title: "Error", text: errMsg, icon: "error" });
    }
  };

  // ---------------- STAFF HANDLERS ----------------
  const openCreateStaffForm = () => {
    setEditingStaff(null);
    setStaffForm({
      name: "",
      email: "",
      phoneCode: "+91",
      phone_no: "",
      role: roles[0]?.role || "",
      password: "",
      gender: "Male",
      country: "India",
      status: 1,
      canEdit: true,
      canDelete: false,
      canExport: true,
      profileImage: null,
    });
    setStaffFormOpen(true);
  };

  const openEditStaffForm = (staff) => {
    setEditingStaff(staff);
    setStaffForm({
      name: staff.name || "",
      email: staff.email || "",
      phoneCode: staff.phoneCode || staff.phone_code || "+91",
      phone_no: staff.phone_no || staff.phone || "",
      role: staff.role || "",
      password: "",
      gender: staff.gender || "Male",
      country: staff.country || "India",
      status: staff.status ?? 1,
      canEdit: Boolean(staff.canEdit),
      canDelete: Boolean(staff.canDelete),
      canExport: Boolean(staff.canExport),
      profileImage: null,
    });
    setStaffFormOpen(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    if (!staffForm.name.trim() || !staffForm.email.trim() || !staffForm.role.trim()) {
      Swal.fire("Validation", "Name, Email, and Role are required.", "warning");
      return;
    }
    if (!editingStaff && !staffForm.password.trim()) {
      Swal.fire("Validation", "Password is required for new staff.", "warning");
      return;
    }
    setStaffSaving(true);
    try {
      const payload = {
        name: staffForm.name.trim(),
        email: staffForm.email.trim(),
        phoneCode: staffForm.phoneCode.trim(),
        phone_no: staffForm.phone_no.trim(),
        role: staffForm.role,
        gender: staffForm.gender,
        country: staffForm.country,
        status: Number(staffForm.status),
        canEdit: Boolean(staffForm.canEdit),
        canDelete: Boolean(staffForm.canDelete),
        canExport: Boolean(staffForm.canExport),
        ...(staffForm.password.trim() ? { password: staffForm.password.trim() } : {}),
        ...(staffForm.profileImage ? { profileImage: staffForm.profileImage } : {}),
      };

      let res;
      if (editingStaff) {
        res = await updatePartnerStaff(moduleType, editingStaff._id, payload, partnerId);
      } else {
        const createPayload =
          moduleType === "insurance" && partnerName
            ? { organization_name: partnerName, ...payload }
            : payload;
        res = await createPartnerStaff(moduleType, createPayload, partnerId);
      }
      setStaffFormOpen(false);
      await loadStaff();
      Swal.fire({
        title: editingStaff ? "Staff Updated" : "Staff Created",
        text:
          !editingStaff && res?.emailSent
            ? "Credentials email sent to the staff member."
            : undefined,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", extractErr(err, "Failed to save staff"), "error");
    } finally {
      setStaffSaving(false);
    }
  };

  const handleToggleStaffStatus = async (staff) => {
    const nextStatus = Number(staff.status) === 1 ? 0 : 1;
    try {
      await updatePartnerStaffStatus(moduleType, staff._id, nextStatus, partnerId);
      await loadStaff();
    } catch (err) {
      Swal.fire("Error", extractErr(err, "Failed to update status"), "error");
    }
  };

  const handleDeleteStaff = async (staff) => {
    const confirm = await Swal.fire({
      title: "Delete Staff?",
      text: `Delete "${staff.name}" (${staff.email})?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Delete",
    });
    if (!confirm.isConfirmed) return;
    try {
      await deletePartnerStaff(moduleType, staff._id, partnerId);
      await loadStaff();
      Swal.fire({ title: "Staff Deleted", icon: "success", timer: 1200, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", extractErr(err, "Failed to delete staff"), "error");
    }
  };

  // ---------------- PERMISSIONS MATRIX HANDLERS ----------------
  const handleTogglePermissionCell = (roleName, endpoint) => {
    setMatrixRows((prev) =>
      prev.map((row) => {
        if (row.role !== roleName) return row;
        const curr = Number(row.permissions?.[endpoint]) === 1 ? 1 : 0;
        return {
          ...row,
          permissions: {
            ...(row.permissions || {}),
            [endpoint]: curr === 1 ? 0 : 1,
          },
        };
      })
    );
  };

  const handleSaveMatrix = async () => {
    setMatrixSaving(true);
    try {
      const permissionsPayload = [];
      matrixRows.forEach((row) => {
        availableEndpoints.forEach((ep) => {
          permissionsPayload.push({
            role: row.role,
            endpoint: ep,
            allow: Number(row.permissions?.[ep]) === 1 ? 1 : 0,
          });
        });
      });
      await savePartnerPermissions(moduleType, permissionsPayload, partnerId);
      Swal.fire({
        title: "Permissions Updated",
        text: "Changes take effect immediately.",
        icon: "success",
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", extractErr(err, "Failed to update permissions"), "error");
    } finally {
      setMatrixSaving(false);
    }
  };

  // ---------------- MY PROFILE HANDLER ----------------
  const handleSaveMyProfile = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const payload = {
        name: profileForm.name.trim(),
        phoneCode: profileForm.phoneCode.trim(),
        phone_no: profileForm.phone_no.trim(),
        gender: profileForm.gender,
        country: profileForm.country,
        ...(profileForm.password.trim() ? { password: profileForm.password.trim() } : {}),
        ...(profileForm.profileImage ? { profileImage: profileForm.profileImage } : {}),
      };
      const res = await updateMyPartnerProfile(moduleType, payload);
      if (res?.data?.name) {
        localStorage.setItem("name", res.data.name);
      }
      setProfileForm((p) => ({ ...p, password: "", profileImage: null }));
      Swal.fire({ title: "Profile Updated", icon: "success", timer: 1300, showConfirmButton: false });
    } catch (err) {
      Swal.fire("Error", extractErr(err, "Failed to update profile"), "error");
    } finally {
      setProfileSaving(false);
    }
  };

  const portalLabel = moduleType === "referral" ? "Referral" : "Insurance";

  const bodyContent = (
    <>
      {/* Tabs */}
        <div className="d-flex flex-wrap gap-2 mb-3 border-bottom pb-2">
          {canAccessStaff && (
            <button
              type="button"
              className={`btn btn-sm ${tab === "staff" ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => setTab("staff")}
            >
              <i className="fa fa-users me-1" /> Staff ({staffList.length})
            </button>
          )}
          {canAccessRoles && (
            <button
              type="button"
              className={`btn btn-sm ${tab === "roles" ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => setTab("roles")}
            >
              <i className="fa fa-id-badge me-1" /> Roles ({roles.length})
            </button>
          )}
          {canAccessPermissions && (
            <button
              type="button"
              className={`btn btn-sm ${tab === "permissions" ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => setTab("permissions")}
            >
              <i className="fa fa-lock me-1" /> Permissions Matrix
            </button>
          )}
          {canAccessProfile && (
            <button
              type="button"
              className={`btn btn-sm ${tab === "profile" ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => setTab("profile")}
            >
              <i className="fa fa-user me-1" /> My Profile
            </button>
          )}
        </div>

        {/* Inline Feedback Banner */}
        {feedback && (
          <div
            className={`alert ${
              feedback.type === "error" ? "alert-danger" : "alert-success"
            } py-2 px-3 mb-3 d-flex justify-content-between align-items-center`}
            style={{ fontSize: "13px" }}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              className="btn-close"
              style={{ fontSize: "10px" }}
              onClick={() => setFeedback(null)}
            />
          </div>
        )}

        {/* TAB 1: STAFF */}
        {tab === "staff" && canAccessStaff && (
          <div>
            <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
              <div className="d-flex flex-wrap gap-2">
                <input
                  type="text"
                  className="form-control form-control-sm"
                  style={{ width: "200px" }}
                  placeholder="Search name, email..."
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                />
                <select
                  className="form-select form-select-sm"
                  style={{ width: "160px" }}
                  value={staffRoleFilter}
                  onChange={(e) => setStaffRoleFilter(e.target.value)}
                >
                  <option value="">All Roles</option>
                  {roles.map((r) => (
                    <option key={r._id} value={r.role}>
                      {r.role}
                    </option>
                  ))}
                </select>
                <select
                  className="form-select form-select-sm"
                  style={{ width: "130px" }}
                  value={staffStatusFilter}
                  onChange={(e) => setStaffStatusFilter(e.target.value)}
                >
                  <option value="all">All Status</option>
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-success"
                onClick={openCreateStaffForm}
              >
                <i className="fa fa-plus me-1" /> Add Staff
              </button>
            </div>

            {staffFormOpen && (
              <form
                onSubmit={handleSaveStaff}
                className="card p-3 mb-3 bg-light border"
              >
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <h6 className="mb-0 fw-bold">
                    {editingStaff ? `Edit Staff: ${editingStaff.name}` : "Create New Staff"}
                  </h6>
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-muted"
                    onClick={() => setStaffFormOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
                <div className="row g-2">
                  <div className="col-md-4">
                    <TextField
                      label="Name *"
                      size="small"
                      fullWidth
                      value={staffForm.name}
                      onChange={(e) => setStaffForm((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-4">
                    <TextField
                      label="Email *"
                      type="email"
                      size="small"
                      fullWidth
                      value={staffForm.email}
                      onChange={(e) => setStaffForm((p) => ({ ...p, email: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-4">
                    <TextField
                      select
                      label="Role *"
                      size="small"
                      fullWidth
                      value={staffForm.role}
                      onChange={(e) => setStaffForm((p) => ({ ...p, role: e.target.value }))}
                    >
                      {roles.map((r) => (
                        <MenuItem key={r._id} value={r.role}>
                          {r.role}
                        </MenuItem>
                      ))}
                    </TextField>
                  </div>
                  <div className="col-md-5">
                    <div className="d-flex align-items-stretch" style={{ gap: "6px" }}>
                      <CountryCodeSelect
                        value={staffForm.phoneCode}
                        onChange={(code) => setStaffForm((p) => ({ ...p, phoneCode: code }))}
                        countries={Countries || []}
                        placeholder="+Code"
                      />
                      <TextField
                        label="Phone"
                        size="small"
                        fullWidth
                        value={staffForm.phone_no}
                        onChange={(e) => setStaffForm((p) => ({ ...p, phone_no: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div className="col-md-3">
                    <TextField
                      label={editingStaff ? "New Password (optional)" : "Password *"}
                      type="password"
                      size="small"
                      fullWidth
                      value={staffForm.password}
                      onChange={(e) => setStaffForm((p) => ({ ...p, password: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-2">
                    <TextField
                      select
                      label="Gender"
                      size="small"
                      fullWidth
                      value={staffForm.gender}
                      onChange={(e) => setStaffForm((p) => ({ ...p, gender: e.target.value }))}
                    >
                      <MenuItem value="Male">Male</MenuItem>
                      <MenuItem value="Female">Female</MenuItem>
                      <MenuItem value="Other">Other</MenuItem>
                    </TextField>
                  </div>
                  <div className="col-md-2">
                    <Autocomplete
                      size="small"
                      options={Countries || []}
                      value={
                        (Countries || []).find(
                          (c) => String(c.name || "").toLowerCase() === String(staffForm.country || "").toLowerCase()
                        ) || null
                      }
                      getOptionLabel={(option) => option?.name || ""}
                      isOptionEqualToValue={(option, value) => option?.name === value?.name}
                      onChange={(_, newVal) =>
                        setStaffForm((p) => ({ ...p, country: newVal?.name || "" }))
                      }
                      renderInput={(params) => (
                        <TextField {...params} label="Country" placeholder="Select Country" size="small" />
                      )}
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small mb-1">Profile Image (optional)</label>
                    <input
                      type="file"
                      accept="image/*"
                      className="form-control form-control-sm"
                      onChange={(e) =>
                        setStaffForm((p) => ({ ...p, profileImage: e.target.files?.[0] || null }))
                      }
                    />
                  </div>
                  <div className="col-md-8 d-flex align-items-end gap-3 flex-wrap pb-1">
                    <label className="form-check-label d-flex align-items-center gap-1 small">
                      <input
                        type="checkbox"
                        checked={Boolean(staffForm.canEdit)}
                        onChange={(e) => setStaffForm((p) => ({ ...p, canEdit: e.target.checked }))}
                      />
                      Can Edit
                    </label>
                    <label className="form-check-label d-flex align-items-center gap-1 small">
                      <input
                        type="checkbox"
                        checked={Boolean(staffForm.canDelete)}
                        onChange={(e) =>
                          setStaffForm((p) => ({ ...p, canDelete: e.target.checked }))
                        }
                      />
                      Can Delete
                    </label>
                    <label className="form-check-label d-flex align-items-center gap-1 small">
                      <input
                        type="checkbox"
                        checked={Boolean(staffForm.canExport)}
                        onChange={(e) =>
                          setStaffForm((p) => ({ ...p, canExport: e.target.checked }))
                        }
                      />
                      Can Export
                    </label>
                    <button
                      type="submit"
                      className="btn btn-sm btn-primary ms-auto"
                      disabled={staffSaving}
                    >
                      {staffSaving ? "Saving..." : editingStaff ? "Update Staff" : "Create Staff"}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {staffLoading ? (
              <div className="text-center py-4">
                <CircularProgress size={26} />
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm table-bordered align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Role</th>
                      <th>Capabilities</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffList.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center text-muted py-3">
                          No staff members found.
                        </td>
                      </tr>
                    ) : (
                      staffList.map((st) => (
                        <tr key={st._id}>
                          <td className="fw-semibold">{st.name}</td>
                          <td>{st.email}</td>
                          <td>
                            {st.phoneCode || st.phone_code || ""} {st.phone_no || st.phone || "—"}
                          </td>
                          <td>
                            <span className="badge bg-info-subtle text-info-emphasis">
                              {st.role}
                            </span>
                          </td>
                          <td className="small">
                            {st.canEdit && <span className="badge bg-primary me-1">Edit</span>}
                            {st.canDelete && <span className="badge bg-danger me-1">Delete</span>}
                            {st.canExport && <span className="badge bg-success">Export</span>}
                            {!st.canEdit && !st.canDelete && !st.canExport && (
                              <span className="text-muted">View Only</span>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              disabled={!allowEdit}
                              onClick={() => handleToggleStaffStatus(st)}
                              className={`btn btn-sm py-0 px-2 ${
                                Number(st.status) === 1 ? "btn-success" : "btn-secondary"
                              }`}
                            >
                              {Number(st.status) === 1 ? "Active" : "Inactive"}
                            </button>
                          </td>
                          <td>
                            <div className="d-flex gap-1">
                              {allowEdit && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-primary py-0 px-2"
                                  onClick={() => openEditStaffForm(st)}
                                >
                                  <i className="fa fa-pencil" />
                                </button>
                              )}
                              {allowDelete && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger py-0 px-2"
                                  onClick={() => handleDeleteStaff(st)}
                                >
                                  <i className="fa fa-trash" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ROLES */}
        {tab === "roles" && canAccessRoles && (
          <div>
            <form onSubmit={handleCreateRole} className="d-flex gap-2 mb-3">
              <input
                type="text"
                className="form-control form-control-sm"
                style={{ maxWidth: "300px" }}
                placeholder="Enter role name (e.g. Claims Officer)"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
              />
              <button type="submit" className="btn btn-sm btn-success" disabled={roleSaving}>
                <i className="fa fa-plus me-1" /> {roleSaving ? "Creating..." : "Create Role"}
              </button>
            </form>

            {rolesLoading ? (
              <div className="text-center py-4">
                <CircularProgress size={26} />
              </div>
            ) : (
              <table className="table table-sm table-bordered align-middle">
                <thead className="table-light">
                  <tr>
                    <th>Role Name</th>
                    <th style={{ width: "160px" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {roles.length === 0 ? (
                    <tr>
                      <td colSpan="2" className="text-center text-muted py-3">
                        No roles created yet.
                      </td>
                    </tr>
                  ) : (
                    roles.map((r) => (
                      <tr key={r._id}>
                        <td>
                          {editingRoleId === r._id ? (
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              value={editingRoleName}
                              onChange={(e) => setEditingRoleName(e.target.value)}
                            />
                          ) : (
                            <span className="fw-semibold">{r.role}</span>
                          )}
                        </td>
                        <td>
                          {editingRoleId === r._id ? (
                            <div className="d-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-sm btn-success py-0 px-2"
                                onClick={() => handleSaveRoleRename(r._id)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-secondary py-0 px-2"
                                onClick={() => setEditingRoleId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="d-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary py-0 px-2"
                                onClick={() => {
                                  setEditingRoleId(r._id);
                                  setEditingRoleName(r.role);
                                }}
                              >
                                <i className="fa fa-pencil" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger py-0 px-2"
                                onClick={() => handleDeleteRole(r)}
                              >
                                <i className="fa fa-trash" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 3: PERMISSIONS MATRIX */}
        {tab === "permissions" && canAccessPermissions && (
          <div>
            {matrixLoading ? (
              <div className="text-center py-4">
                <CircularProgress size={26} />
              </div>
            ) : matrixRows.length === 0 ? (
              <p className="text-muted">Create a role first to configure permissions.</p>
            ) : (
              <>
                <div className="table-responsive" style={{ maxHeight: "420px" }}>
                  <table className="table table-sm table-bordered align-middle text-center">
                    <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 1 }}>
                      <tr>
                        <th className="text-start">Role</th>
                        {availableEndpoints.map((ep) => (
                          <th key={ep} className="small text-nowrap">
                            {ep.replace("/", "").replace(/_/g, " ")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {matrixRows.map((row) => (
                        <tr key={row.Id || row.role}>
                          <td className="text-start fw-semibold text-nowrap">{row.role}</td>
                          {availableEndpoints.map((ep) => (
                            <td key={ep}>
                              <input
                                type="checkbox"
                                checked={Number(row.permissions?.[ep]) === 1}
                                onChange={() => handleTogglePermissionCell(row.role, ep)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="d-flex justify-content-end mt-3">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={matrixSaving}
                    onClick={handleSaveMatrix}
                  >
                    {matrixSaving ? "Saving..." : "Save Permissions"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: MY PROFILE (Staff) */}
        {tab === "profile" && canAccessProfile && (
          <form onSubmit={handleSaveMyProfile} className="row g-3">
            <div className="col-md-6">
              <TextField
                label="Name"
                size="small"
                fullWidth
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="col-md-6">
              <div className="d-flex align-items-stretch" style={{ gap: "6px" }}>
                <CountryCodeSelect
                  value={profileForm.phoneCode}
                  onChange={(code) => setProfileForm((p) => ({ ...p, phoneCode: code }))}
                  countries={Countries || []}
                  placeholder="+Code"
                />
                <TextField
                  label="Phone"
                  size="small"
                  fullWidth
                  value={profileForm.phone_no}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone_no: e.target.value }))}
                />
              </div>
            </div>
            <div className="col-md-4">
              <TextField
                select
                label="Gender"
                size="small"
                fullWidth
                value={profileForm.gender}
                onChange={(e) => setProfileForm((p) => ({ ...p, gender: e.target.value }))}
              >
                <MenuItem value="Male">Male</MenuItem>
                <MenuItem value="Female">Female</MenuItem>
                <MenuItem value="Other">Other</MenuItem>
              </TextField>
            </div>
            <div className="col-md-4">
              <Autocomplete
                size="small"
                options={Countries || []}
                value={
                  (Countries || []).find(
                    (c) => String(c.name || "").toLowerCase() === String(profileForm.country || "").toLowerCase()
                  ) || null
                }
                getOptionLabel={(option) => option?.name || ""}
                isOptionEqualToValue={(option, value) => option?.name === value?.name}
                onChange={(_, newVal) =>
                  setProfileForm((p) => ({ ...p, country: newVal?.name || "" }))
                }
                renderInput={(params) => (
                  <TextField {...params} label="Country" placeholder="Select Country" size="small" />
                )}
              />
            </div>
            <div className="col-md-4">
              <TextField
                label="New Password (optional)"
                type="password"
                size="small"
                fullWidth
                value={profileForm.password}
                onChange={(e) => setProfileForm((p) => ({ ...p, password: e.target.value }))}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label small mb-1">Profile Image (optional)</label>
              <input
                type="file"
                accept="image/*"
                className="form-control form-control-sm"
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, profileImage: e.target.files?.[0] || null }))
                }
              />
            </div>
            <div className="col-12 d-flex justify-content-end">
              <Button type="submit" variant="contained" size="small" disabled={profileSaving}>
                {profileSaving ? "Saving..." : "Update My Profile"}
              </Button>
            </div>
          </form>
        )}
    </>
  );

  if (asPage) {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="card border-0 shadow-sm" style={{ borderRadius: "10px" }}>
            <div className="card-header bg-white border-bottom d-flex justify-content-between align-items-center py-3">
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h5 className="mb-0 fw-bold">
                  {portalLabel} Team, Roles &amp; Permissions
                </h5>
                {(partnerName || partnerId) && (
                  <span className="badge bg-primary-subtle text-primary">
                    {partnerName ? `${partnerName} ` : ""}
                    {partnerId ? `(${partnerId})` : ""}
                  </span>
                )}
              </div>
            </div>
            <div className="card-body">{bodyContent}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle className="d-flex justify-content-between align-items-center border-bottom">
        <div>
          <span className="fw-bold">
            {portalLabel} Team, Roles &amp; Permissions
          </span>
          {(partnerName || partnerId) && (
            <span className="ms-2 badge bg-primary-subtle text-primary">
              {partnerName ? `${partnerName} ` : ""}
              {partnerId ? `(${partnerId})` : ""}
            </span>
          )}
        </div>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent className="pt-3">{bodyContent}</DialogContent>

      <DialogActions className="border-top">
        <Button onClick={onClose} size="small">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
