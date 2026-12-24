import "./App.css";
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from "react-router-dom";
import React, { Suspense, lazy } from "react";
import { AdminLogin } from "./pages/authentication/AdminLogin";
import { Forgot } from "./pages/authentication/Forgot";
import { Provider } from "react-redux";
import { store } from "./store/store";
import Main from "./components/Admin";
import Protected from "./components/Protected";
import SessionSync from "./components/SessionSync";
import { AuthOpt } from "./pages/authentication/AuthOpt";
import { ResetPassword } from "./pages/authentication/ResetPassword";
import GlobalCallNotificationManager from "./components/GlobalCallNotificationManager";
import ErrorBoundary from "./components/ErrorBoundary";
import OmcaPageLoader from "./components/OmcaPageLoader";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const PatientAgingMonitorPage = () => <Dashboard agingOnly />;
const Patient = lazy(() => import("./pages/Patient/Patient"));
const Appointment = lazy(() => import("./pages/Appointments/Appointments"));
const History = lazy(() => import("./pages/History"));
const Reports = lazy(() => import("./pages/Reports"));
const Earnings = lazy(() => import("./pages/Earning"));
const PaymentData = lazy(() => import("./pages/PaymentData/PaymentData"));
const HospitalCommission = lazy(() => import("./pages/HospitalCommission/HospitalCommission"));
const GopPaymentsPage = lazy(() => import("./pages/GopPayments/GopPaymentsPage"));
const EmployeeActivityDashboard = lazy(() => import("./pages/ActivityLog/EmployeeActivityDashboard"));
const Inquiry = lazy(() => import("./pages/Inquiry"));
const Treatments = lazy(() => import("./pages/Treatments/Treatments"));
const Hospitals = lazy(() => import("./pages/Hospitals/Hospitals"));
const Countries = lazy(() => import("./pages/Countries/Countries"));
const Staff = lazy(() => import("./pages/Staff/Staff"));
const StaffTeams = lazy(() => import("./pages/StaffTeams/StaffTeams"));
const Doctors = lazy(() => import("./pages/Doctors/Doctors"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Settings = lazy(() => import("./pages/Settings"));
const Profile = lazy(() => import("./pages/Profile"));
const EditProfile = lazy(() => import("./pages/EditProfile"));
const AddAppointments = lazy(() => import("./pages/Appointments/AddAppointments"));
const EditAppointments = lazy(() => import("./pages/Appointments/EditAppointments"));
const AddPatient = lazy(() => import("./pages/Patient/AddPatient"));
const EditPatient = lazy(() => import("./pages/Patient/EditPatient"));
const AddTreatments = lazy(() => import("./pages/Treatments/AddTreatments"));
const EditTreatments = lazy(() => import("./pages/Treatments/EditTreatments"));
const AddStaff = lazy(() => import("./pages/Staff/AddStaff"));
const EditStaff = lazy(() => import("./pages/Staff/EditStaff"));
const AddCountries = lazy(() => import("./pages/Countries/AddCountries"));
const EditCountries = lazy(() => import("./pages/Countries/EditCountries"));
const AddHospitals = lazy(() => import("./pages/Hospitals/AddHospitals"));
const EditHospitals = lazy(() => import("./pages/Hospitals/EditHospitals"));
const Permission = lazy(() => import("../src/pages/Permission/Permission"));
const PatientDetail = lazy(() => import("./pages/Patient/PatientDetail"));
const AddEnquiry = lazy(() => import("./pages/Enquiry/AddEnquiry"));
const EditEnquiry = lazy(() => import("./pages/Enquiry/EditEnquiry"));
const AddPatientTreatment = lazy(() => import("./pages/Patient/AddPatientTreatment"));
const Services = lazy(() => import("./pages/Services Section/AllServices"));
const AddServices = lazy(() => import("../src/pages/Services Section/AddServices"));
const ChnagePassword = lazy(() => import("./pages/ChnagePassword"));
const EnquiryDetail = lazy(() => import("./pages/Enquiry/EnquiryDetail"));
const Newpermission = lazy(() => import("./pages/Permission/Newpermission"));
const EditService = lazy(() => import("./pages/Services Section/EditService"));
const Totaluser = lazy(() => import("./pages/Hospitals/Totaluser"));
const PAymentpdf = lazy(() => import("./pages/Patient/PAymentpdf"));
const Pagefilterdata = lazy(() => import("./pages/Pagefilterdata"));
const ActivityTracker = lazy(() => import("./pages/ActivityTracker"));
const ActivityUser = lazy(() => import("./pages/ActivityUser"));
const Currency = lazy(() => import("./pages/Currency/Currency"));
const Addcurrency = lazy(() => import("./pages/Currency/Addcurrency"));
const EditCurrency = lazy(() => import("./pages/Currency/EditCurrency"));
const EditPatientTreatment = lazy(() => import("./pages/Patient/EditPatientTreatment"));
const Ambulanceserviceview = lazy(() => import("./pages/Enquiry/Ambulanceserviceview"));
const EnquiryDetailAmbulance = lazy(() => import("./pages/Enquiry/EnquiryDetailAmbulance"));
const AmbulanceRequestForm = lazy(() => import("./pages/Enquiry/AmbulanceRequestForm"));
const AirAmbulanceRequestForm = lazy(() => import("./pages/Enquiry/AirAmbulanceRequestForm"));
const TreatmentEstimateForm = lazy(() => import("./pages/Enquiry/TreatmentEstimateForm"));
const Airambulanceview = lazy(() => import("./pages/Enquiry/Airambulanceview"));
const Medicalescortservice = lazy(() => import("./pages/Enquiry/Medicalescortservice"));
const SosDetail = lazy(() => import("./pages/Enquiry/SosDetail"));
const GerGeneraalEnquiry = lazy(() => import("./pages/Genera Enquiry/GerGeneralEnquiry"));
const GeneralEnquiryRequestForm = lazy(() => import("./pages/Genera Enquiry/GeneralEnquiryRequestForm"));
const ActivityLog = lazy(() => import("./pages/ActivityLog/ActivityLog"));
const ActivityLogDetail = lazy(() => import("./pages/ActivityLog/ActivityLogDetail"));
const Roles = lazy(() => import("./pages/Roles/Roles"));
const Nopermission = lazy(() => import("./pages/Nopermission"));
const Messages = lazy(() => import("./pages/Messages/Messages"));
const PatientTravel = lazy(() => import("./pages/Patient/PatientTravel"));
const GuestHouses = lazy(() => import("./pages/GuestHouses/GuestHouses"));
const Orders = lazy(() => import("./pages/Orders/Orders"));
const OrderDetail = lazy(() => import("./pages/Orders/OrderDetail"));
const CreateOrder = lazy(() => import("./pages/Orders/CreateOrder"));
const DirectorMessages = lazy(() => import("./pages/DirectorMessages/DirectorMessages"));
const Referrals = lazy(() => import("./pages/Referral/Referrals"));
const Insurances = lazy(() => import("./pages/Insurance/Insurances"));
const Physiotherapy = lazy(() => import("./pages/Physiotherapy/Physiotherapy"));
const GuestHouseServices = lazy(() => import("./pages/GuestHouseServices/GuestHouseServices"));
const DailyReportSettings = lazy(() => import("./pages/DailyReportSettings/DailyReportSettings"));
const AppUsers = lazy(() => import("./pages/AppUsers/AppUsers"));
const OmcafMembers = lazy(() => import("./pages/OmcafMembers/OmcafMembers"));
const WpFoundation = lazy(() => import("./pages/WpFoundation/WpFoundation"));
const PartnerRolesStaffPage = lazy(() => import("./pages/PartnerAccess/PartnerRolesStaffPage"));

function App() {
  return (
    <>
      <Provider store={store}>
        <Router>
          <ErrorBoundary>
            <SessionSync />
            <GlobalCallNotificationManager />
            <Suspense fallback={<OmcaPageLoader />}>
            <Routes>
            <Route path="/" element={<AdminLogin />} />
            <Route path="/referral-login" element={<AdminLogin initialTab="referral" />} />
            <Route path="/referral/login" element={<AdminLogin initialTab="referral" />} />
            <Route path="/insurance-login" element={<AdminLogin initialTab="insurance" />} />
            <Route path="/insurance/login" element={<AdminLogin initialTab="insurance" />} />
            <Route path="/Forgot" element={<Forgot />} />
            <Route path="/opt" element={<AuthOpt />} />
            <Route path="/Reset" element={<ResetPassword />} />
            <Route
              path="/Dashboard"
              element={<Protected Component={Dashboard} />}
            />
            <Route
              path="/Admin/patient-aging-monitor"
              element={<Protected Component={PatientAgingMonitorPage} />}
            />
            <Route path="/app-users" element={<Navigate to="/Admin/app-users" replace />} />
            <Route path="/App_Users" element={<Navigate to="/Admin/app-users" replace />} />
            <Route path="/Admin" element={<Protected Component={Main} />}>
              <Route index path="/Admin/Permission" element={<Permission />} />
              <Route
                index
                path="/Admin/no-permission"
                element={<Nopermission />}
              />
              <Route
                index
                path="/Admin/New-Permission"
                element={<Newpermission />}
              />
              <Route index path="/Admin/app-users" element={<AppUsers />} />
              <Route index path="/Admin/App_Users" element={<AppUsers />} />
              <Route index path="/Admin/omcaf-members" element={<OmcafMembers />} />
              <Route index path="/Admin/OMCAF_Members" element={<OmcafMembers />} />
              <Route index path="/Admin/wp-foundation" element={<WpFoundation />} />
              <Route index path="/Admin/WP_Foundation" element={<WpFoundation />} />
              <Route index path="/Admin/partner-roles-staff" element={<PartnerRolesStaffPage />} />
              <Route index path="/Admin/patients" element={<Patient />} />
              <Route index path="/Admin/patient-travel" element={<PatientTravel />} />
              <Route index path="/Admin/physiotherapy" element={<Physiotherapy />} />
              <Route index path="/Admin/messages" element={<Messages />} />
              <Route
                index
                path="/Admin/director-messages"
                element={<DirectorMessages />}
              />
              <Route
                index
                path="/Admin/Director_Messages"
                element={<DirectorMessages />}
              />
              <Route
                index
                path="/Admin/chnage-password"
                element={<ChnagePassword />}
              />
              <Route
                index
                path="/Admin/appointments"
                element={<Appointment />}
              />
              <Route index path="/Admin/history" element={<History />} />
              <Route
                index
                path="/Admin/activity-logs"
                element={<ActivityLog />}
              />
              <Route
                index
                path="/Admin/activity-log-detail"
                element={<ActivityLogDetail />}
              />
              <Route index path="/Admin/Reports" element={<Reports />} />
              <Route index path="/Admin/reports" element={<Reports />} />
              <Route index path="/Admin/earnings" element={<Earnings />} />
              <Route
                index
                path="/Admin/payment-data"
                element={<PaymentData />}
              />
              <Route
                index
                path="/Admin/hospital-commission"
                element={<HospitalCommission />}
              />
              <Route
                index
                path="/Admin/gop-payments"
                element={<GopPaymentsPage />}
              />
              <Route
                index
                path="/Admin/employee-activity"
                element={<EmployeeActivityDashboard />}
              />
              <Route in path="/Admin/inquiry" element={<Inquiry />} />
              <Route index path="/Admin/Services" element={<Services />} />
              <Route
                index
                path="/Admin/edit-service"
                element={<EditService />}
              />
              <Route
                index
                path="/Admin/add-Services"
                element={<AddServices />}
              />
              <Route index path="/Admin/treatments" element={<Treatments />} />
              <Route index path="/Admin/hospitals" element={<Hospitals />} />
              <Route index path="/Admin/countries" element={<Countries />} />
              <Route
                index
                path="/Admin/guesthouses"
                element={<GuestHouses />}
              />
              <Route
                index
                path="/Admin/guest-houses"
                element={<GuestHouses />}
              />
              <Route
                index
                path="/Admin/guesthouse-services"
                element={<GuestHouseServices />}
              />
              <Route
                index
                path="/Admin/referrals"
                element={<Referrals />}
              />
              <Route
                index
                path="/Admin/referral"
                element={<Referrals />}
              />
              <Route
                index
                path="/Admin/insurances"
                element={<Insurances />}
              />
              <Route
                index
                path="/Admin/insurance"
                element={<Insurances />}
              />
              <Route index path="/Admin/orders" element={<Orders />} />
              <Route
                index
                path="/Admin/orders/create"
                element={<CreateOrder />}
              />
              <Route
                index
                path="/Admin/orders/:orderId"
                element={<OrderDetail />}
              />
              <Route
                index
                path="/Admin/order-detail"
                element={<OrderDetail />}
              />
              <Route
                index
                path="/Admin/orderDetails"
                element={<OrderDetail />}
              />

              <Route index path="/Admin/staff" element={<Staff />} />
              <Route index path="/Admin/staff-teams" element={<StaffTeams />} />
              <Route index path="/Admin/doctors" element={<Doctors />} />
              <Route
                index
                path="/Admin/notifications"
                element={<Notifications />}
              />
              <Route index path="/Admin/settings" element={<Settings />} />
              <Route
                index
                path="/Admin/daily-report-settings"
                element={<DailyReportSettings />}
              />
              <Route index path="/Admin/profile" element={<Profile />} />
              <Route
                index
                path="/Admin/Activity-user"
                element={<ActivityUser />}
              />
              <Route
                index
                path="/Admin/Activity-tracker"
                element={<ActivityTracker />}
              />
              <Route
                index
                path="/Admin/edit-profile"
                element={<EditProfile />}
              />
              <Route
                index
                path="/Admin/add-appointments"
                element={<AddAppointments />}
              />
              <Route
                path="/Admin/edit-appointments"
                index
                element={<EditAppointments />}
              />
              <Route index path="/Admin/add-patient" element={<AddPatient />} />
              <Route
                index
                path="/Admin/edit-patient"
                element={<EditPatient />}
              />
              <Route
                index
                path="/Admin/add-treatments"
                element={<AddTreatments />}
              />
              <Route
                index
                path="/Admin/edit-treatments"
                element={<EditTreatments />}
              />
              <Route index path="/Admin/add-staff" element={<AddStaff />} />
              <Route index path="/Admin/edit-staff" element={<EditStaff />} />
              <Route
                index
                path="/Admin/add-countries"
                element={<AddCountries />}
              />
              <Route index path="/Admin/currency" element={<Currency />} />
              <Route
                index
                path="/Admin/Addcurrency"
                element={<Addcurrency />}
              />
              <Route
                index
                path="/Admin/edit-Currency"
                element={<EditCurrency />}
              />
              <Route
                index
                path="/Admin/edit-countries"
                element={<EditCountries />}
              />
              <Route
                index
                path="/Admin/add-hospitals"
                element={<AddHospitals />}
              />
              <Route index path="/Admin/totalUser" element={<Totaluser />} />
              <Route
                index
                path="/Admin/edit-hospitals"
                element={<EditHospitals />}
              />
              <Route
                index
                path="/Admin/filterdtata"
                element={<Pagefilterdata />}
              />
              <Route
                index
                path="/Admin/Patient-Detail"
                element={<PatientDetail />}
              />
              <Route
                index
                path="/Admin/Patient-Pdfdetails"
                element={<PAymentpdf />}
              />
              <Route
                index
                path="/Admin/General_Enquiries"
                element={<GerGeneraalEnquiry />}
              />
              <Route
                index
                path="/Admin/add-general-enquiry/:formKey"
                element={<GeneralEnquiryRequestForm />}
              />
              <Route
                index
                path="/Admin/edit-general-enquiry/:formKey"
                element={<GeneralEnquiryRequestForm />}
              />

              <Route index path="/Admin/add-Enquiry" element={<AddEnquiry />} />
              <Route
                index
                path="/Admin/edit-Enquiry"
                element={<EditEnquiry />}
              />
              <Route
                Patient-Detail
                path="/Admin/add-patient-treatment"
                element={<AddPatientTreatment />}
              />
              <Route
                Patient-Detail
                path="/Admin/Edit-patient-treatment"
                element={<EditPatientTreatment />}
              />
              <Route
                index
                path="/Admin/Enquiry-Detail"
                element={<EnquiryDetail />}
              />
              <Route
                index
                path="/Admin/Enquiry-DetailAmbulance"
                element={<EnquiryDetailAmbulance />}
              />
              <Route
                index
                path="/Admin/add-ambulance"
                element={<AmbulanceRequestForm />}
              />
              <Route
                index
                path="/Admin/edit-ambulance"
                element={<AmbulanceRequestForm />}
              />
              <Route
                index
                path="/Admin/add-air-ambulance"
                element={<AirAmbulanceRequestForm />}
              />
              <Route
                index
                path="/Admin/edit-air-ambulance"
                element={<AirAmbulanceRequestForm />}
              />
              <Route
                index
                path="/Admin/add-treatment-estimate"
                element={<TreatmentEstimateForm />}
              />
              <Route
                index
                path="/Admin/edit-treatment-estimate"
                element={<TreatmentEstimateForm />}
              />
              <Route
                index
                path="/Admin/airambulanceview"
                element={<Airambulanceview />}
              />
              <Route index path="/Admin/roles" element={<Roles />} />
              <Route
                index
                path="/Admin/medicalescortservice"
                element={<Medicalescortservice />}
              />
              <Route
                index
                path="/Admin/Ambulance-Detail"
                element={<Ambulanceserviceview />}
              />
              <Route index path="/Admin/SOS-Detail" element={<SosDetail />} />
            </Route>
            <Route
              path="/Director_Messages"
              element={<Navigate to="/Admin/director-messages" replace />}
            />
            <Route
              path="/orderDetails"
              element={<OrderDetailsRedirect />}
            />
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </Router>
      </Provider>
    </>
  );
}

function OrderDetailsRedirect() {
  const location = useLocation();
  return <Navigate to={`/Admin/orderDetails${location.search}`} replace />;
}

export default App;
