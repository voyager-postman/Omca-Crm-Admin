import React, { useState, useEffect } from "react";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import Swal from "sweetalert2";
import {
  addGHMoreServices,
  createGHServiceRecord,
  deleteGHSingleService,
  fetchGHServiceCatalog,
  fetchGHServiceDetails,
  fetchGHServicesList,
  updateGHSingleService,
} from "../../../services/guestHouseServicesApi";

const ITEM_STATUSES = ["In Progress", "Completed", "Cancelled", "Pending"];

export default function AddServicesModal({ open, onClose, record = null, onSuccess }) {
  const [loading, setLoading] = useState(false);

  // Active bookings list for selection
  const [activeBookings, setActiveBookings] = useState([]);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [bookingIdInput, setBookingIdInput] = useState("");

  // Master catalog presets
  const [catalogList, setCatalogList] = useState([]);

  // Existing already-attached services for the selected booking
  const [existingServices, setExistingServices] = useState([]);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [editingExistingId, setEditingExistingId] = useState(null);
  const [editExistingForm, setEditExistingForm] = useState({
    unit_price: "",
    quantity: 1,
    discount_percentage: 0,
    date: "",
    status: "In Progress",
    notes: "",
  });
  const [savingExistingId, setSavingExistingId] = useState(null);

  // 2. Services & Amenities rows
  const [services, setServices] = useState([
    {
      serviceName: "",
      serviceCode: "",
      price: "",
      quantity: 1,
      duration: "One-Time",
      discount_percentage: 0,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      notes: "",
    },
  ]);

  // 3. Food & Dining / Meal Services rows
  const [foodServices, setFoodServices] = useState([
    {
      serviceName: "",
      serviceCode: "SVC-FOOD",
      price: "",
      quantity: 1,
      duration: "Day",
      discount_percentage: 0,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      notes: "",
    },
  ]);

  // 4. Physiotherapy Bills rows
  const [physioServices, setPhysioServices] = useState([
    {
      physiotherapy_name: "",
      code: "SVC-PHYSIO",
      price_per_session: "",
      sessions: 1,
      disc: 0,
      date: new Date().toISOString().slice(0, 10),
      notes: "",
    },
  ]);

  // Overall discount
  const [overallDiscount, setOverallDiscount] = useState(0);
  const [initialOverallDiscount, setInitialOverallDiscount] = useState(0);

  useEffect(() => {
    if (open) {
      loadCatalog();
      loadActiveBookings();

      if (record) {
        setSelectedBooking(record);
        const recId = record.booking_id || (record.id ? `GH-${record.id}` : record.guestHouseServiceId || "");
        setBookingIdInput(recId);
        setExistingServices(Array.isArray(record.services) ? record.services : []);
        const fetchId = record.booking_id || record.id || record._id || record.guestHouseServiceId;
        if (fetchId) {
          loadExistingServices(fetchId);
        }
      } else {
        setSelectedBooking(null);
        setBookingIdInput("");
        setExistingServices([]);
      }
      setEditingExistingId(null);

      setServices([
        {
          serviceName: "",
          serviceCode: "",
          price: "",
          quantity: 1,
          duration: "One-Time",
          discount_percentage: 0,
          startDate: new Date().toISOString().slice(0, 10),
          endDate: "",
          notes: "",
        },
      ]);
      setFoodServices([
        {
          serviceName: "",
          serviceCode: "SVC-FOOD",
          price: "",
          quantity: 1,
          duration: "Day",
          discount_percentage: 0,
          startDate: new Date().toISOString().slice(0, 10),
          endDate: "",
          notes: "",
        },
      ]);
      setPhysioServices([
        {
          physiotherapy_name: "",
          code: "SVC-PHYSIO",
          price_per_session: "",
          sessions: 1,
          disc: 0,
          date: new Date().toISOString().slice(0, 10),
          notes: "",
        },
      ]);
      const initDisc = record
        ? Number(record.discount_percentage ?? record.services_discount_pct ?? 0)
        : 0;
      setOverallDiscount(initDisc);
      setInitialOverallDiscount(initDisc);
    }
  }, [open, record]);

  const loadExistingServices = async (identifier) => {
    if (!identifier) {
      setExistingServices([]);
      return;
    }
    setLoadingExisting(true);
    try {
      const details = await fetchGHServiceDetails(identifier);
      if (details && Array.isArray(details.services)) {
        setExistingServices(details.services);
      } else {
        setExistingServices([]);
      }
      if (details && (details.discount_percentage !== undefined || details.services_discount_pct !== undefined)) {
        const fetchedDisc = Number(details.discount_percentage ?? details.services_discount_pct ?? 0);
        setOverallDiscount(fetchedDisc);
        setInitialOverallDiscount(fetchedDisc);
      }
    } catch (e) {
      console.warn("Could not load existing services:", e);
    } finally {
      setLoadingExisting(false);
    }
  };

  const loadActiveBookings = async () => {
    try {
      const res = await fetchGHServicesList({ limit: 10 });
      setActiveBookings(res?.data || []);
    } catch (e) {
      console.warn("Could not load bookings for selector:", e);
    }
  };

  const loadCatalog = async () => {
    try {
      const data = await fetchGHServiceCatalog();
      if (Array.isArray(data) && data.length > 0) {
        setCatalogList(data);
      }
    } catch (e) {
      console.warn("Could not load catalog in AddServicesModal:", e);
    }
  };

  // Fallback default catalog presets if catalog is empty
  const displayCatalog =
    catalogList.length > 0
      ? catalogList
      : [
          { service_name: "Airport Transfer (Pickup/Drop)", service_code: "SVC-AIR", default_price: 1500, duration: "One-Time" },
          { service_name: "Attendant / Caregiver", service_code: "SVC-ATT", default_price: 1200, duration: "Day" },
          { service_name: "Breakfast (Daily)", service_code: "SVC-BRK", default_price: 250, duration: "Day" },
          { service_name: "Dinner", service_code: "SVC-DIN", default_price: 350, duration: "Day" },
          { service_name: "Doctor Room Visit", service_code: "SVC-DOC", default_price: 1000, duration: "One-Time" },
          { service_name: "Laundry Service", service_code: "SVC-LAU", default_price: 200, duration: "One-Time" },
          { service_name: "Lunch (Dietary)", service_code: "SVC-LUN", default_price: 350, duration: "Day" },
          { service_name: "Wheelchair Assistance", service_code: "SVC-WCH", default_price: 300, duration: "Day" },
        ];

  // Quick Preset pills
  const amenityPills = [
    { name: "Laundry Service", code: "SVC-LAU", price: 200, duration: "One-Time" },
    { name: "Special Nursing Care", code: "SVC-NUR", price: 1200, duration: "Day" },
    { name: "Airport Drop / Pickup", code: "SVC-AIR", price: 1500, duration: "One-Time" },
    { name: "Wheelchair Assistance", code: "SVC-WCH", price: 300, duration: "Day" },
  ];

  const foodPills = [
    { name: "Breakfast", code: "SVC-BRK", price: 250, duration: "Day" },
    { name: "Lunch", code: "SVC-LUN", price: 350, duration: "Day" },
    { name: "Dinner", code: "SVC-DIN", price: 350, duration: "Day" },
    { name: "Evening Snacks", code: "SVC-SNK", price: 150, duration: "Day" },
  ];

  if (!open) return null;

  const handleBookingSelect = (e) => {
    const val = e.target.value;
    const found = activeBookings.find(
      (b) => String(b.booking_id) === val || String(b.id) === val
    );
    setSelectedBooking(found || null);
    setBookingIdInput(found ? found.booking_id || found.id : val);
    setEditingExistingId(null);
    if (found) {
      setExistingServices(Array.isArray(found.services) ? found.services : []);
      loadExistingServices(found.booking_id || found.id);
    } else {
      setExistingServices([]);
    }
  };

  const handleBookingIdChange = (e) => {
    const val = e.target.value;
    setBookingIdInput(val);
    const found = activeBookings.find(
      (b) =>
        String(b.booking_id).toLowerCase() === val.trim().toLowerCase() ||
        String(b.id) === val.trim()
    );
    setSelectedBooking(found || null);
    setEditingExistingId(null);
    if (found) {
      setExistingServices(Array.isArray(found.services) ? found.services : []);
      loadExistingServices(found.booking_id || found.id);
    } else if (!val.trim()) {
      setExistingServices([]);
    }
  };

  const getActiveBookingIdentifier = () => {
    return (
      bookingIdInput ||
      selectedBooking?.booking_id ||
      selectedBooking?.id ||
      record?.booking_id ||
      record?.id ||
      ""
    ).trim();
  };

  const startEditExisting = (svc) => {
    const svcId = svc.id || svc._id || svc.serviceId;
    const rawDate = svc.date || svc.service_date || svc.start_date || "";
    setEditingExistingId(svcId);
    setEditExistingForm({
      unit_price: svc.unit_price !== undefined ? svc.unit_price : svc.price ?? "",
      quantity: svc.quantity ?? 1,
      discount_percentage: svc.discount_percentage ?? 0,
      date: rawDate ? String(rawDate).slice(0, 10) : "",
      status: svc.status || "In Progress",
      notes: svc.notes || svc.description || "",
    });
  };

  const cancelEditExisting = () => {
    setEditingExistingId(null);
  };

  const handleSaveExisting = async (svc) => {
    const identifier = getActiveBookingIdentifier();
    const svcId = svc.id || svc._id || svc.serviceId;
    if (!identifier || !svcId) return;

    setSavingExistingId(svcId);
    try {
      await updateGHSingleService(identifier, svcId, {
        unit_price: Number(editExistingForm.unit_price) || 0,
        quantity: Math.max(1, Number(editExistingForm.quantity) || 1),
        discount_percentage: Number(editExistingForm.discount_percentage) || 0,
        ...(editExistingForm.date ? { date: editExistingForm.date } : {}),
        status: editExistingForm.status,
        notes: editExistingForm.notes.trim() || undefined,
      });
      setEditingExistingId(null);
      await loadExistingServices(identifier);
      if (onSuccess) onSuccess();
      Swal.fire({
        title: "Service Updated!",
        text: `"${svc.service_name || svc.serviceName || "Service"}" has been updated.`,
        icon: "success",
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", typeof err === "string" ? err : err?.message || "Failed to update service", "error");
    } finally {
      setSavingExistingId(null);
    }
  };

  const handleDeleteExisting = async (svc) => {
    const identifier = getActiveBookingIdentifier();
    const svcId = svc.id || svc._id || svc.serviceId;
    if (!identifier || !svcId) return;
    const sName = svc.service_name || svc.serviceName || "Service Item";

    const result = await Swal.fire({
      title: "Remove Service Item?",
      text: `Are you sure you want to remove "${sName}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      confirmButtonText: "Yes, Delete",
    });

    if (result.isConfirmed) {
      setSavingExistingId(svcId);
      try {
        await deleteGHSingleService(identifier, svcId);
        await loadExistingServices(identifier);
        if (onSuccess) onSuccess();
        Swal.fire({
          title: "Removed!",
          text: `"${sName}" removed successfully.`,
          icon: "success",
          timer: 1300,
          showConfirmButton: false,
        });
      } catch (err) {
        Swal.fire("Error", typeof err === "string" ? err : err?.message || "Failed to remove item", "error");
      } finally {
        setSavingExistingId(null);
      }
    }
  };

  // --- Amenity Service Handlers ---
  const handleServiceChange = (index, field, value) => {
    setServices((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleApplyPreset = (catItem) => {
    const last = services[services.length - 1];
    const newObj = {
      serviceName: catItem.service_name || catItem.name,
      serviceCode: catItem.service_code || catItem.code || "",
      price: Number(catItem.default_price || catItem.price || 0),
      quantity: 1,
      duration: catItem.duration || "One-Time",
      discount_percentage: 0,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      notes: catItem.description || "",
    };

    if (services.length === 1 && !last.serviceName && !last.price) {
      setServices([newObj]);
    } else {
      setServices((prev) => [...prev, newObj]);
    }
  };

  const addRow = () => {
    setServices((prev) => [
      ...prev,
      {
        serviceName: "",
        serviceCode: "",
        price: "",
        quantity: 1,
        duration: "One-Time",
        discount_percentage: 0,
        startDate: new Date().toISOString().slice(0, 10),
        endDate: "",
        notes: "",
      },
    ]);
  };

  const removeRow = (index) => {
    if (services.length === 1) {
      setServices([
        {
          serviceName: "",
          serviceCode: "",
          price: "",
          quantity: 1,
          duration: "One-Time",
          discount_percentage: 0,
          startDate: new Date().toISOString().slice(0, 10),
          endDate: "",
          notes: "",
        },
      ]);
      return;
    }
    setServices((prev) => prev.filter((_, i) => i !== index));
  };

  // --- Food & Meal Service Handlers ---
  const handleFoodChange = (index, field, value) => {
    setFoodServices((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleApplyFoodPreset = (pill) => {
    const last = foodServices[foodServices.length - 1];
    const newObj = {
      serviceName: pill.name,
      serviceCode: pill.code || "SVC-FOOD",
      price: Number(pill.price || 0),
      quantity: 1,
      duration: pill.duration || "Day",
      discount_percentage: 0,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      notes: "",
    };

    if (foodServices.length === 1 && !last.serviceName && !last.price) {
      setFoodServices([newObj]);
    } else {
      setFoodServices((prev) => [...prev, newObj]);
    }
  };

  const addFoodRow = () => {
    setFoodServices((prev) => [
      ...prev,
      {
        serviceName: "",
        serviceCode: "SVC-FOOD",
        price: "",
        quantity: 1,
        duration: "Day",
        discount_percentage: 0,
        startDate: new Date().toISOString().slice(0, 10),
        endDate: "",
        notes: "",
      },
    ]);
  };

  const removeFoodRow = (index) => {
    if (foodServices.length === 1) {
      setFoodServices([
        {
          serviceName: "",
          serviceCode: "SVC-FOOD",
          price: "",
          quantity: 1,
          duration: "Day",
          discount_percentage: 0,
          startDate: new Date().toISOString().slice(0, 10),
          endDate: "",
          notes: "",
        },
      ]);
      return;
    }
    setFoodServices((prev) => prev.filter((_, i) => i !== index));
  };

  // --- 4. Physiotherapy Bills Handlers ---
  const handlePhysioChange = (index, field, value) => {
    setPhysioServices((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const addPhysioRow = () => {
    setPhysioServices((prev) => [
      ...prev,
      {
        physiotherapy_name: "",
        code: "SVC-PHYSIO",
        price_per_session: "",
        sessions: 1,
        disc: 0,
        date: new Date().toISOString().slice(0, 10),
        notes: "",
      },
    ]);
  };

  const removePhysioRow = (index) => {
    if (physioServices.length === 1) {
      setPhysioServices([
        {
          physiotherapy_name: "",
          code: "SVC-PHYSIO",
          price_per_session: "",
          sessions: 1,
          disc: 0,
          date: new Date().toISOString().slice(0, 10),
          notes: "",
        },
      ]);
      return;
    }
    setPhysioServices((prev) => prev.filter((_, i) => i !== index));
  };

  // --- Toggle & Active State Handlers for Presets & Pills ---
  const matchesServiceRow = (rowName, rowCode, targetName, targetCode) => {
    const rName = (rowName || "").trim().toLowerCase();
    const rCode = (rowCode || "").trim().toLowerCase();
    // Ignore empty placeholder rows (e.g. default food row with serviceCode="SVC-FOOD" and empty serviceName)
    if (!rName) return false;
    return (targetName && rName === targetName) || (targetCode && rCode === targetCode);
  };

  const isAlreadyAttachedPreset = (cat) => {
    const catName = (cat.service_name || cat.name || "").trim().toLowerCase();
    const catCode = (cat.service_code || cat.code || "").trim().toLowerCase();
    return existingServices.some((s) =>
      matchesServiceRow(s.service_name || s.serviceName, s.service_code || s.serviceCode, catName, catCode)
    );
  };

  const isCatalogPresetActive = (cat) => {
    const catName = (cat.service_name || cat.name || "").trim().toLowerCase();
    const catCode = (cat.service_code || cat.code || "").trim().toLowerCase();

    const inAmenities = services.some((s) =>
      matchesServiceRow(s.serviceName, s.serviceCode, catName, catCode)
    );
    if (inAmenities) return true;

    return foodServices.some((f) =>
      matchesServiceRow(f.serviceName, f.serviceCode, catName, catCode)
    );
  };

  const handleToggleCatalogPreset = (cat) => {
    const catName = (cat.service_name || cat.name || "").trim().toLowerCase();
    const catCode = (cat.service_code || cat.code || "").trim().toLowerCase();

    // If already in amenities, remove it
    const aIdx = services.findIndex((s) =>
      matchesServiceRow(s.serviceName, s.serviceCode, catName, catCode)
    );
    if (aIdx !== -1) {
      removeRow(aIdx);
      return;
    }

    // If already in food, remove it
    const fIdx = foodServices.findIndex((f) =>
      matchesServiceRow(f.serviceName, f.serviceCode, catName, catCode)
    );
    if (fIdx !== -1) {
      removeFoodRow(fIdx);
      return;
    }

    // Otherwise add it
    const isFoodItem =
      (cat.service_code && cat.service_code.toUpperCase().includes("FOOD")) ||
      (cat.service_code && cat.service_code.toUpperCase().includes("BRK")) ||
      (cat.service_code && cat.service_code.toUpperCase().includes("LUN")) ||
      (cat.service_code && cat.service_code.toUpperCase().includes("DIN")) ||
      (cat.service_name && /breakfast|lunch|dinner|meal|snack|dining|food/i.test(cat.service_name));

    if (isFoodItem) {
      handleApplyFoodPreset({
        name: cat.service_name || cat.name,
        code: cat.service_code || cat.code || "SVC-FOOD",
        price: cat.default_price || cat.price || 0,
        duration: cat.duration || "Day",
      });
    } else {
      handleApplyPreset(cat);
    }
  };

  const isAmenityPillActive = (pill) => {
    const pillName = (pill.name || "").trim().toLowerCase();
    const pillCode = (pill.code || "").trim().toLowerCase();
    return services.some((s) =>
      matchesServiceRow(s.serviceName, s.serviceCode, pillName, pillCode)
    );
  };

  const handleToggleAmenityPill = (pill) => {
    const pillName = (pill.name || "").trim().toLowerCase();
    const pillCode = (pill.code || "").trim().toLowerCase();
    const idx = services.findIndex((s) =>
      matchesServiceRow(s.serviceName, s.serviceCode, pillName, pillCode)
    );
    if (idx !== -1) {
      removeRow(idx);
    } else {
      handleApplyPreset({
        service_name: pill.name,
        service_code: pill.code,
        default_price: pill.price,
        duration: pill.duration,
      });
    }
  };

  const isFoodPillActive = (pill) => {
    const pillName = (pill.name || "").trim().toLowerCase();
    const pillCode = (pill.code || "").trim().toLowerCase();
    return foodServices.some((f) =>
      matchesServiceRow(f.serviceName, f.serviceCode, pillName, pillCode)
    );
  };

  const handleToggleFoodPill = (pill) => {
    const pillName = (pill.name || "").trim().toLowerCase();
    const pillCode = (pill.code || "").trim().toLowerCase();
    const idx = foodServices.findIndex((f) =>
      matchesServiceRow(f.serviceName, f.serviceCode, pillName, pillCode)
    );
    if (idx !== -1) {
      removeFoodRow(idx);
    } else {
      handleApplyFoodPreset(pill);
    }
  };

  // Financial calculations
  const calculateListTotal = (list) => {
    return list.reduce((sum, item) => {
      if (!item.serviceName?.trim() && !item.price) return sum;
      const p = Number(item.price) || 0;
      const q = Number(item.quantity) || 1;
      const d = Number(item.discount_percentage) || 0;
      const base = p * q;
      return sum + (d ? base - (base * d) / 100 : base);
    }, 0);
  };

  const amenitiesSubtotal = calculateListTotal(services);
  const foodSubtotal = calculateListTotal(foodServices);
  const physioSubtotal = physioServices.reduce((sum, item) => {
    if (!item.physiotherapy_name?.trim() && !item.price_per_session) return sum;
    const p = Number(item.price_per_session) || 0;
    const s = Number(item.sessions) || 1;
    const d = Number(item.disc) || 0;
    const base = p * s;
    return sum + (d ? base - (base * d) / 100 : base);
  }, 0);
  const existingSubtotal = existingServices.reduce((sum, svc) => {
    if (svc.final_price !== undefined) return sum + (Number(svc.final_price) || 0);
    const uPrice = Number(svc.unit_price !== undefined ? svc.unit_price : svc.price || 0);
    const qty = Number(svc.quantity || 1);
    const disc = Number(svc.discount_percentage || 0);
    const base = uPrice * qty;
    return sum + Math.max(0, base - (base * disc) / 100);
  }, 0);
  const grossTotal = amenitiesSubtotal + foodSubtotal + physioSubtotal;
  const combinedGross = existingSubtotal + grossTotal;

  const discountVal = Number(overallDiscount) || 0;
  const finalCost = discountVal
    ? Math.max(0, combinedGross - (combinedGross * discountVal) / 100)
    : combinedGross;

  const handleSubmit = async (e) => {
    e.preventDefault();

    const targetBookingId = (
      bookingIdInput ||
      selectedBooking?.booking_id ||
      selectedBooking?.id ||
      record?.booking_id ||
      record?.id ||
      ""
    ).trim();

    if (!targetBookingId) {
      Swal.fire("Validation Error", "Please choose an active stay booking or enter the Booking ID.", "warning");
      return;
    }

    const validAmenities = services.filter((s) => s.serviceName.trim() && Number(s.price) >= 0);
    const validFood = foodServices.filter((s) => s.serviceName.trim() && Number(s.price) >= 0);
    const partialPhysio = physioServices.some(
      (p) =>
        (p.physiotherapy_name.trim() && (p.price_per_session === "" || p.price_per_session == null)) ||
        (!p.physiotherapy_name.trim() && p.price_per_session !== "" && p.price_per_session != null)
    );
    if (partialPhysio) {
      Swal.fire(
        "Validation Error",
        "Please enter both Physiotherapy name and Price/Session for each physiotherapy row.",
        "warning"
      );
      return;
    }
    const validPhysio = physioServices.filter(
      (p) => p.physiotherapy_name.trim() && p.price_per_session !== "" && Number(p.price_per_session) >= 0
    );
    const allAddOns = [...validAmenities, ...validFood];
    const hasNewItems = allAddOns.length > 0 || validPhysio.length > 0;
    const discountChanged =
      existingServices.length > 0 && discountVal !== Number(initialOverallDiscount);

    if (!hasNewItems && !discountChanged) {
      Swal.fire("Validation Error", "Please provide at least one valid service, meal, or physiotherapy item with a name and price, or update the Overall Discount.", "warning");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        booking_id: targetBookingId,
        discount_percentage: discountVal,
        services: [
          ...allAddOns.map((s) => ({
            service_name: s.serviceName.trim(),
            serviceName: s.serviceName.trim(),
            service_code: s.serviceCode?.trim() || undefined,
            serviceCode: s.serviceCode?.trim() || undefined,
            category: s.serviceCode?.startsWith("SVC-FOOD") ? "food" : "amenity",
            unit_price: Number(s.price),
            price: Number(s.price),
            quantity: Number(s.quantity) || 1,
            duration: s.duration,
            discount_percentage: Number(s.discount_percentage) || 0,
            date: s.startDate || undefined,
            startDate: s.startDate || undefined,
            endDate: s.endDate || undefined,
            dietary_requirements: s.notes?.trim() || undefined,
            notes: s.notes?.trim() || undefined,
          })),
          ...validPhysio.map((p) => ({
            service_name: p.physiotherapy_name.trim(),
            serviceName: p.physiotherapy_name.trim(),
            service_code: p.code?.trim() || "SVC-PHYSIO",
            serviceCode: p.code?.trim() || "SVC-PHYSIO",
            category: "physiotherapy",
            unit_price: Number(p.price_per_session),
            price: Number(p.price_per_session),
            quantity: Number(p.sessions) || 1,
            duration: "Session",
            discount_percentage: Number(p.disc) || 0,
            date: p.date || undefined,
            notes: p.notes?.trim() || undefined,
          })),
        ],
        ...(validPhysio.length > 0
          ? {
              physiotherapy: validPhysio.map((p) => ({
                physiotherapy_name: p.physiotherapy_name.trim(),
                code: p.code?.trim() || "SVC-PHYSIO",
                price_per_session: Number(p.price_per_session),
                sessions: Number(p.sessions) || 1,
                disc: Number(p.disc) || 0,
                date: p.date || undefined,
                notes: p.notes?.trim() || undefined,
              })),
            }
          : {}),
      };

      // Call add-service or create endpoint
      try {
        await addGHMoreServices(targetBookingId, payload);
      } catch (addErr) {
        // Fallback to create endpoint if booking had no services record yet
        await createGHServiceRecord(payload);
      }

      const totalCount = allAddOns.length + validPhysio.length;
      Swal.fire({
        title: hasNewItems ? "Services Attached!" : "Overall Discount Updated!",
        text: hasNewItems
          ? `Successfully linked ${totalCount} service(s) to booking ${targetBookingId}.`
          : `Overall discount updated to ${discountVal}% for booking ${targetBookingId}.`,
        icon: "success",
        timer: 1800,
        showConfirmButton: false,
      });

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error("Error attaching services:", err);
      Swal.fire("Error", typeof err === "string" ? err : err?.message || "Failed to attach services", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      className="gh-modal-dialog gh-modal-md"
      scroll="paper"
      disableAutoFocus
      disableRestoreFocus
      PaperProps={{
        style: {
          borderRadius: "16px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          maxHeight: "calc(100vh - 40px)",
          height: "min(880px, calc(100vh - 40px))",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35)",
        },
      }}
    >
      {/* Header (Screenshot 2) */}
      <div
        className="gh-modal-header"
        style={{
          background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
          padding: "16px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          color: "#fff",
          flexShrink: 0,
        }}
      >
        <div className="d-flex align-items-center gap-2">
          <div
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "50%",
              background: "rgba(255,255,255,0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <i className="fa fa-concierge-bell fs-5" />
          </div>
          <div>
            <h5 className="mb-0 fw-bold" style={{ fontSize: "17px", color: "#fff" }}>
              Add Services & Billing to Guest House Stay
            </h5>
            <small style={{ color: "rgba(255,255,255,0.88)" }}>
              Link add-on amenities, meals, transport, and payments to a patient's stay
            </small>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{
            background: "none",
            border: "none",
            color: "#fff",
            fontSize: "20px",
            cursor: "pointer",
          }}
        >
          <i className="fa fa-times" />
        </button>
      </div>

      <DialogContent
        style={{
          padding: "20px 24px",
          backgroundColor: "#f8fafc",
          flex: "1 1 auto",
          overflowY: "auto",
        }}
      >
        <form id="gh-add-services-link-form" onSubmit={handleSubmit}>
          {/* 1. Select Guest House Stay Booking (Screenshot 2) */}
          <div className="card border-0 shadow-sm p-3 mb-3 bg-white" style={{ borderRadius: "10px" }}>
            <h6 className="fw-bold text-dark mb-1" style={{ fontSize: "14px" }}>
              <i className="fa fa-bed text-primary me-2" />
              1. Select Guest House Stay Booking
            </h6>
            <p className="text-muted small mb-2">
              Services and payments link directly to the patient's room stay in the system.
            </p>

            <div className="row g-2 align-items-center">
              <div className="col-md-7">
                <label className="form-label small fw-semibold text-dark mb-1">
                  Choose Active Booking:
                </label>
                <select
                  className="form-select form-select-sm"
                  value={selectedBooking?.booking_id || selectedBooking?.id || ""}
                  onChange={handleBookingSelect}
                >
                  <option value="">-- Choose from Recent Bookings --</option>
                  {activeBookings.map((b) => (
                    <option key={b.id || b.booking_id} value={b.booking_id || b.id}>
                      {b.booking_id || `GH-${b.id}`} • {b.name} ({b.guest_house_name || "Guest House"})
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-5">
                <label className="form-label small fw-semibold text-dark mb-1">
                  Or Enter Booking ID:
                </label>
                <input
                  type="text"
                  placeholder="e.g. GH-2026-000001 or 1"
                  value={bookingIdInput}
                  onChange={handleBookingIdChange}
                  className="form-control form-control-sm"
                />
              </div>
            </div>

            {selectedBooking && (
              <div className="mt-2 p-2 rounded bg-light border text-dark small">
                <strong>Patient:</strong> {selectedBooking.name} (ID: {selectedBooking.user_id}) •{" "}
                <strong>Stay:</strong> {selectedBooking.guest_house_name} ({selectedBooking.checkin} → {selectedBooking.checkout})
              </div>
            )}
          </div>

          {/* Already Attached Services (View, Edit & Delete existing items) */}
          {(selectedBooking || bookingIdInput.trim()) && (
            <div className="card border-0 shadow-sm p-3 mb-3 bg-white" style={{ borderRadius: "10px" }}>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="fw-bold text-dark mb-0" style={{ fontSize: "14px" }}>
                  <i className="fa fa-list-check text-success me-2" />
                  Already Attached Services ({existingServices.length})
                </h6>
                <small className="text-muted">Edit or remove existing services below</small>
              </div>

              {loadingExisting ? (
                <div className="text-center py-3 text-muted small">
                  <i className="fa fa-spinner fa-spin me-1" /> Loading existing services...
                </div>
              ) : existingServices.length === 0 ? (
                <div className="text-muted small py-2">
                  No services attached to this booking yet. Use presets or rows below to add new services.
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0" style={{ fontSize: "12.5px" }}>
                    <thead className="table-light">
                      <tr>
                        <th>#</th>
                        <th>Service</th>
                        <th>Code</th>
                        <th>Unit Price ($)</th>
                        <th>Qty</th>
                        <th>Disc %</th>
                        <th>Date</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {existingServices.map((svc, idx) => {
                        const svcId = svc.id || svc._id || svc.serviceId || idx;
                        const isEditing = editingExistingId === svcId;
                        const isSaving = savingExistingId === svcId;
                        const uPrice = Number(
                          isEditing
                            ? editExistingForm.unit_price
                            : svc.unit_price !== undefined
                            ? svc.unit_price
                            : svc.price || 0
                        );
                        const qty = Number(isEditing ? editExistingForm.quantity : svc.quantity || 1);
                        const disc = Number(
                          isEditing ? editExistingForm.discount_percentage : svc.discount_percentage || 0
                        );
                        const rowBase = uPrice * qty;
                        const computedTotal = Math.max(0, rowBase - (rowBase * disc) / 100);
                        const displayTotal =
                          !isEditing && svc.final_price !== undefined
                            ? Number(svc.final_price)
                            : computedTotal;

                        return (
                          <tr key={svcId}>
                            <td className="text-muted">{idx + 1}</td>
                            <td>
                              <strong className="text-dark d-block">
                                {svc.service_name || svc.serviceName || "Service"}
                              </strong>
                              {isEditing ? (
                                <input
                                  type="text"
                                  className="form-control form-control-sm mt-1"
                                  placeholder="Notes..."
                                  value={editExistingForm.notes}
                                  onChange={(e) =>
                                    setEditExistingForm((prev) => ({ ...prev, notes: e.target.value }))
                                  }
                                />
                              ) : (
                                (svc.notes || svc.description) && (
                                  <small className="text-muted">{svc.notes || svc.description}</small>
                                )
                              )}
                            </td>
                            <td>
                              <span className="badge bg-light text-muted border">
                                {svc.service_code || svc.serviceCode || "-"}
                              </span>
                            </td>
                            <td style={{ width: "100px" }}>
                              {isEditing ? (
                                <input
                                  type="number"
                                  className="form-control form-control-sm"
                                  min="0"
                                  step="any"
                                  value={editExistingForm.unit_price}
                                  onChange={(e) =>
                                    setEditExistingForm((prev) => ({ ...prev, unit_price: e.target.value }))
                                  }
                                />
                              ) : (
                                `$${uPrice.toLocaleString()}`
                              )}
                            </td>
                            <td style={{ width: "75px" }}>
                              {isEditing ? (
                                <input
                                  type="number"
                                  className="form-control form-control-sm"
                                  min="1"
                                  value={editExistingForm.quantity}
                                  onChange={(e) =>
                                    setEditExistingForm((prev) => ({ ...prev, quantity: e.target.value }))
                                  }
                                />
                              ) : (
                                qty
                              )}
                            </td>
                            <td style={{ width: "80px" }}>
                              {isEditing ? (
                                <input
                                  type="number"
                                  className="form-control form-control-sm"
                                  min="0"
                                  max="100"
                                  step="any"
                                  value={editExistingForm.discount_percentage}
                                  onChange={(e) =>
                                    setEditExistingForm((prev) => ({
                                      ...prev,
                                      discount_percentage: e.target.value,
                                    }))
                                  }
                                />
                              ) : disc ? (
                                `${disc}%`
                              ) : (
                                "-"
                              )}
                            </td>
                            <td className="text-nowrap" style={{ width: "130px" }}>
                              {isEditing ? (
                                <input
                                  type="date"
                                  className="form-control form-control-sm"
                                  value={editExistingForm.date}
                                  onChange={(e) =>
                                    setEditExistingForm((prev) => ({
                                      ...prev,
                                      date: e.target.value,
                                    }))
                                  }
                                />
                              ) : (
                                svc.date || svc.service_date || svc.start_date || "-"
                              )}
                            </td>
                            <td className="fw-bold text-success">${displayTotal.toLocaleString()}</td>
                            <td style={{ width: "125px" }}>
                              {isEditing ? (
                                <select
                                  className="form-select form-select-sm"
                                  value={editExistingForm.status}
                                  onChange={(e) =>
                                    setEditExistingForm((prev) => ({ ...prev, status: e.target.value }))
                                  }
                                >
                                  {ITEM_STATUSES.map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span
                                  className={`badge ${
                                    svc.status === "Completed"
                                      ? "bg-success"
                                      : svc.status === "Cancelled"
                                      ? "bg-danger"
                                      : "bg-info text-white"
                                  }`}
                                  style={{ fontSize: "10.5px" }}
                                >
                                  {svc.status || "In Progress"}
                                </span>
                              )}
                            </td>
                            <td className="text-end text-nowrap">
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-success btn-sm py-0 px-2 me-1"
                                    disabled={isSaving}
                                    onClick={() => handleSaveExisting(svc)}
                                    title="Save changes"
                                  >
                                    {isSaving ? (
                                      <i className="fa fa-spinner fa-spin" />
                                    ) : (
                                      <i className="fa fa-check" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline-secondary btn-sm py-0 px-2"
                                    disabled={isSaving}
                                    onClick={cancelEditExisting}
                                    title="Cancel edit"
                                  >
                                    <i className="fa fa-times" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-sm text-primary p-1 me-1"
                                    disabled={isSaving}
                                    onClick={() => startEditExisting(svc)}
                                    title="Edit Service Item"
                                  >
                                    <i className="fa fa-edit" />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm text-danger p-1"
                                    disabled={isSaving}
                                    onClick={() => handleDeleteExisting(svc)}
                                    title="Delete Service Item"
                                  >
                                    <i className="fa fa-trash-alt" />
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Quick Catalog Presets (Screenshot 2) */}
          <div className="card border-0 shadow-sm p-3 mb-3 bg-white" style={{ borderRadius: "10px" }}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="small fw-bold text-dark">
                <i className="fa fa-tags text-primary me-1" /> Quick Catalog Presets
              </span>
              <small className="text-muted">Click to add new service item</small>
            </div>

            <div className="d-flex flex-wrap gap-2">
              {displayCatalog.map((cat) => {
                const active = isCatalogPresetActive(cat);
                const alreadyAdded = isAlreadyAttachedPreset(cat);
                return (
                  <button
                    key={cat.id || cat.service_code || cat.service_name}
                    type="button"
                    className={`gh-catalog-preset-btn ${active ? "active" : ""}`}
                    onClick={() => handleToggleCatalogPreset(cat)}
                    title={
                      active
                        ? `Selected to add: Click to remove ${cat.service_name}`
                        : alreadyAdded
                        ? `Already attached to booking (click to add another)`
                        : `Click to add ${cat.service_name}`
                    }
                  >
                    {active ? (
                      <i className="fa fa-check me-1" style={{ fontSize: "11px" }} />
                    ) : alreadyAdded ? (
                      <i className="fa fa-check-circle text-success me-1" style={{ fontSize: "11px" }} />
                    ) : null}
                    <span>{cat.service_name}</span>
                    <strong>
                      ${Number(cat.default_price || cat.price || 0).toLocaleString()}
                    </strong>
                    {alreadyAdded && !active && (
                      <span
                        className="badge bg-success-subtle text-success border border-success-subtle ms-1"
                        style={{ fontSize: "9.5px", padding: "1px 5px" }}
                      >
                        Added
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Services & Amenities Requested */}
          <div className="card border-0 shadow-sm p-3 mb-3 bg-white" style={{ borderRadius: "10px" }}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
              <div className="d-flex align-items-center gap-2">
                <h6 className="fw-bold text-dark mb-0" style={{ fontSize: "14px" }}>
                  <i className="fa fa-concierge-bell text-primary me-2" />
                  2. Services & Amenities Requested ({services.length})
                </h6>
                <span className="badge bg-light text-muted border fw-normal" style={{ fontSize: "11px" }}>
                  Optional - add general services
                </span>
              </div>

              {/* Quick Pills for Amenities */}
              <div className="d-flex flex-wrap align-items-center gap-2">
                <div className="d-flex flex-wrap gap-1">
                  {amenityPills.map((pill) => {
                    const active = isAmenityPillActive(pill);
                    return (
                      <button
                        key={pill.name}
                        type="button"
                        className={`gh-pill-btn-amenity ${active ? "active" : ""}`}
                        onClick={() => handleToggleAmenityPill(pill)}
                        title={active ? `Active: Click to remove ${pill.name}` : `Click to add ${pill.name}`}
                      >
                        <i className={`fa ${active ? "fa-check" : "fa-plus"} me-1`} style={{ fontSize: "10px" }} />
                        {pill.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
                  onClick={addRow}
                >
                  <i className="fa fa-plus" /> Add Service Row
                </button>
              </div>
            </div>

            <div className="d-flex flex-column gap-3 mt-2">
              {services.map((item, idx) => {
                const rowBase = (Number(item.price) || 0) * (Number(item.quantity) || 1);
                const rowDisc = ((Number(item.discount_percentage) || 0) * rowBase) / 100;
                const rowFinal = Math.max(0, rowBase - rowDisc);

                return (
                  <div key={idx} className="p-3 border rounded bg-light">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="badge bg-secondary text-white" style={{ fontSize: "10.5px" }}>
                        Amenity Service #{idx + 1}
                      </span>
                      {(services.length > 1 || item.serviceName || item.price) && (
                        <button
                          type="button"
                          className="gh-btn-remove-row"
                          onClick={() => removeRow(idx)}
                          title="Remove this service"
                        >
                          <i className="fa fa-trash-alt" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    {/* Top inputs line */}
                    <div className="row g-2 align-items-center">
                      <div className="col-md-3">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Service Name:
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. Laundry, Nursing, Transport..."
                          value={item.serviceName}
                          onChange={(e) => handleServiceChange(idx, "serviceName", e.target.value)}
                        />
                      </div>

                      <div className="col-md-2">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Code:
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="SVC-..."
                          value={item.serviceCode}
                          onChange={(e) => handleServiceChange(idx, "serviceCode", e.target.value)}
                        />
                      </div>

                      <div className="col-md-2">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Unit Price ($):
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="0"
                          step="any"
                          placeholder="Price"
                          value={item.price}
                          onChange={(e) => handleServiceChange(idx, "price", e.target.value)}
                        />
                      </div>

                      <div className="col-md-1">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Qty:
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => handleServiceChange(idx, "quantity", e.target.value)}
                        />
                      </div>

                      <div className="col-md-1">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Disc %:
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="0"
                          max="100"
                          step="any"
                          value={item.discount_percentage}
                          onChange={(e) => handleServiceChange(idx, "discount_percentage", e.target.value)}
                        />
                      </div>

                      <div className="col-md-3 text-end">
                        <label className="form-label text-muted mb-0 d-block" style={{ fontSize: "11px" }}>
                          Row Total:
                        </label>
                        <strong className="text-success small d-block">
                          ${rowFinal.toLocaleString()}
                        </strong>
                      </div>
                    </div>

                    {/* Bottom inputs line: Date & Specific notes/instructions */}
                    <div className="row g-2 mt-1 align-items-center">
                      <div className="col-md-3">
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          title="Service Date"
                          value={item.startDate || ""}
                          onChange={(e) => handleServiceChange(idx, "startDate", e.target.value)}
                        />
                      </div>
                      <div className="col-md-9">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Specific notes/instructions..."
                          value={item.notes}
                          onChange={(e) => handleServiceChange(idx, "notes", e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Food & Dining / Meal Services Requested */}
          <div className="card border-0 shadow-sm p-3 mb-3 bg-white" style={{ borderRadius: "10px" }}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
              <div className="d-flex align-items-center gap-2">
                <h6 className="fw-bold text-dark mb-0" style={{ fontSize: "14px" }}>
                  <i className="fa fa-utensils text-warning me-2" />
                  3. Food & Dining / Meal Services Requested ({foodServices.length})
                </h6>
                <span className="badge bg-light text-muted border fw-normal" style={{ fontSize: "11px" }}>
                  Optional - add meals & dietary plans
                </span>
              </div>

              {/* Quick Pills for Meals */}
              <div className="d-flex flex-wrap align-items-center gap-2">
                <div className="d-flex flex-wrap gap-1">
                  {foodPills.map((pill) => {
                    const active = isFoodPillActive(pill);
                    return (
                      <button
                        key={pill.name}
                        type="button"
                        className={`gh-pill-btn-food ${active ? "active" : ""}`}
                        onClick={() => handleToggleFoodPill(pill)}
                        title={active ? `Active: Click to remove ${pill.name}` : `Click to add ${pill.name}`}
                      >
                        <i className={`fa ${active ? "fa-check" : "fa-plus"} me-1`} style={{ fontSize: "10px" }} />
                        {pill.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="btn btn-outline-warning btn-sm text-dark d-flex align-items-center gap-1"
                  onClick={addFoodRow}
                >
                  <i className="fa fa-plus" /> Add Meal Item
                </button>
              </div>
            </div>

            <div className="d-flex flex-column gap-3 mt-2">
              {foodServices.map((item, idx) => {
                const rowBase = (Number(item.price) || 0) * (Number(item.quantity) || 1);
                const rowDisc = ((Number(item.discount_percentage) || 0) * rowBase) / 100;
                const rowFinal = Math.max(0, rowBase - rowDisc);

                return (
                  <div key={idx} className="p-3 border rounded bg-light">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="badge bg-warning text-dark" style={{ fontSize: "10.5px" }}>
                        Meal #{idx + 1}
                      </span>
                      {(foodServices.length > 1 || item.serviceName || item.price) && (
                        <button
                          type="button"
                          className="gh-btn-remove-row"
                          onClick={() => removeFoodRow(idx)}
                          title="Remove this meal item"
                        >
                          <i className="fa fa-trash-alt" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="row g-2 align-items-center">
                      <div className="col-md-3">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Meal Plan / Item:
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. Breakfast, Lunch, Dinner..."
                          value={item.serviceName}
                          onChange={(e) => handleFoodChange(idx, "serviceName", e.target.value)}
                        />
                      </div>

                      <div className="col-md-2">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Code:
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="SVC-FOOD"
                          value={item.serviceCode}
                          onChange={(e) => handleFoodChange(idx, "serviceCode", e.target.value)}
                        />
                      </div>

                      <div className="col-md-2">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Price ($):
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="0"
                          step="any"
                          placeholder="Price"
                          value={item.price}
                          onChange={(e) => handleFoodChange(idx, "price", e.target.value)}
                        />
                      </div>

                      <div className="col-md-1">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Qty:
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => handleFoodChange(idx, "quantity", e.target.value)}
                        />
                      </div>

                      <div className="col-md-1">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Disc %:
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="0"
                          max="100"
                          step="any"
                          value={item.discount_percentage}
                          onChange={(e) => handleFoodChange(idx, "discount_percentage", e.target.value)}
                        />
                      </div>

                      <div className="col-md-3 text-end">
                        <label className="form-label text-muted mb-0 d-block" style={{ fontSize: "11px" }}>
                          Total:
                        </label>
                        <strong className="text-success small d-block">
                          ${rowFinal.toLocaleString()}
                        </strong>
                      </div>
                    </div>

                    <div className="row g-2 mt-1 align-items-center">
                      <div className="col-md-3">
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          title="Meal Date"
                          value={item.startDate || ""}
                          onChange={(e) => handleFoodChange(idx, "startDate", e.target.value)}
                        />
                      </div>
                      <div className="col-md-9">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Dietary requirements (e.g. Vegetarian, diabetic, no salt)..."
                          value={item.notes}
                          onChange={(e) => handleFoodChange(idx, "notes", e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Physiotherapy Bills */}
          <div className="card border-0 shadow-sm p-3 mb-3 bg-white" style={{ borderRadius: "10px" }}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
              <div className="d-flex align-items-center gap-2">
                <h6 className="fw-bold text-dark mb-0" style={{ fontSize: "14px" }}>
                  <i className="fa fa-heartbeat text-info me-2" />
                  4. Physiotherapy Bills ({physioServices.length})
                </h6>
                <span className="badge bg-light text-muted border fw-normal" style={{ fontSize: "11px" }}>
                  Optional - add physiotherapy sessions
                </span>
              </div>

              <button
                type="button"
                className="btn btn-outline-warning btn-sm text-dark d-flex align-items-center gap-1"
                onClick={addPhysioRow}
              >
                <i className="fa fa-plus" /> Add Record
              </button>
            </div>

            <div className="d-flex flex-column gap-3 mt-2">
              {physioServices.map((item, idx) => {
                const rowBase = (Number(item.price_per_session) || 0) * (Number(item.sessions) || 1);
                const rowDisc = ((Number(item.disc) || 0) * rowBase) / 100;
                const rowFinal = Math.max(0, rowBase - rowDisc);

                return (
                  <div key={idx} className="p-3 border rounded bg-light">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="badge bg-info text-white" style={{ fontSize: "10.5px" }}>
                        Physiotherapy #{idx + 1}
                      </span>
                      {(physioServices.length > 1 || item.physiotherapy_name || item.price_per_session) && (
                        <button
                          type="button"
                          className="gh-btn-remove-row"
                          onClick={() => removePhysioRow(idx)}
                          title="Remove this physiotherapy record"
                        >
                          <i className="fa fa-trash-alt" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="row g-2 align-items-center">
                      <div className="col-md-3">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Physiotherapy:
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. Knee Rehab Physiotherapy"
                          value={item.physiotherapy_name}
                          onChange={(e) => handlePhysioChange(idx, "physiotherapy_name", e.target.value)}
                        />
                      </div>

                      <div className="col-md-2">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Code:
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="SVC-PHYSIO"
                          value={item.code}
                          onChange={(e) => handlePhysioChange(idx, "code", e.target.value)}
                        />
                      </div>

                      <div className="col-md-2">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Price/Session ($):
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="0"
                          step="any"
                          placeholder="Price"
                          value={item.price_per_session}
                          onChange={(e) => handlePhysioChange(idx, "price_per_session", e.target.value)}
                        />
                      </div>

                      <div className="col-md-1">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Sessions:
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="1"
                          value={item.sessions}
                          onChange={(e) => handlePhysioChange(idx, "sessions", e.target.value)}
                        />
                      </div>

                      <div className="col-md-1">
                        <label className="form-label text-muted mb-0" style={{ fontSize: "11px" }}>
                          Discount %:
                        </label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          min="0"
                          max="100"
                          step="any"
                          value={item.disc}
                          onChange={(e) => handlePhysioChange(idx, "disc", e.target.value)}
                        />
                      </div>

                      <div className="col-md-3 text-end">
                        <label className="form-label text-muted mb-0 d-block" style={{ fontSize: "11px" }}>
                          Total:
                        </label>
                        <strong className="text-success small d-block">
                          ${rowFinal.toLocaleString()}
                        </strong>
                      </div>
                    </div>

                    <div className="row g-2 mt-1 align-items-center">
                      <div className="col-md-3">
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          title="Physiotherapy Date"
                          value={item.date || ""}
                          onChange={(e) => handlePhysioChange(idx, "date", e.target.value)}
                        />
                      </div>
                      <div className="col-md-9">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Physiotherapy notes (e.g. Morning knee exercises)..."
                          value={item.notes}
                          onChange={(e) => handlePhysioChange(idx, "notes", e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Overall Services Discount (%) and Final Services Cost Breakdown */}
          <div className="card border-0 shadow-sm p-3 mb-3 bg-white" style={{ borderRadius: "10px" }}>
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div className="d-flex align-items-center gap-3 flex-wrap">
                {existingServices.length > 0 && (
                  <div className="small text-muted">
                    Existing: <strong className="text-dark">${existingSubtotal.toLocaleString()}</strong>
                  </div>
                )}
                <div className="small text-muted">
                  Amenities: <strong className="text-dark">${amenitiesSubtotal.toLocaleString()}</strong>
                </div>
                <div className="small text-muted">
                  Food & Meals: <strong className="text-dark">${foodSubtotal.toLocaleString()}</strong>
                </div>
                <div className="small text-muted">
                  Physiotherapy: <strong className="text-dark">${physioSubtotal.toLocaleString()}</strong>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <label className="form-label small fw-semibold text-dark mb-0">
                    Overall Discount (%):
                  </label>
                  <input
                    type="number"
                    className="form-control form-control-sm"
                    style={{ width: "80px" }}
                    min="0"
                    max="100"
                    step="any"
                    value={overallDiscount}
                    onChange={(e) => setOverallDiscount(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <span className="small text-muted me-2">Final Services Cost:</span>
                <strong className="fs-5 text-primary">${finalCost.toLocaleString()}</strong>
              </div>
            </div>
          </div>
        </form>
      </DialogContent>

      {/* Footer (Screenshot 2: Cancel, Save & Attach Services) */}
      <div
        className="gh-modal-footer"
        style={{
          padding: "14px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background: "#fff",
          borderTop: "1px solid #e2e8f0",
          boxShadow: "0 -4px 12px rgba(0,0,0,0.04)",
          flexShrink: 0,
        }}
      >
        <button type="button" className="btn btn-outline-secondary btn-sm px-4" onClick={onClose}>
          Cancel
        </button>

        <button
          type="submit"
          form="gh-add-services-link-form"
          className="btn btn-primary btn-sm px-4 fw-bold shadow-sm"
          disabled={loading}
          style={{ backgroundColor: "#0284c7", borderColor: "#0284c7" }}
        >
          {loading ? (
            <>
              <i className="fa fa-spinner fa-spin me-1" /> Attaching...
            </>
          ) : (
            <>
              <i className="fa fa-check me-1" /> Save & Attach Services
            </>
          )}
        </button>
      </div>
    </Dialog>
  );
}
