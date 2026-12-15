import AdminDashboardClient from "../../../components/admin/AdminDashboardClient";

export const metadata = {
  title: "Admin Dashboard | Smart Safar Faisalabad",
  description: "Administrative console for fleet operations, routes, active shifts, and real-time transit telemetry.",
};

export default function AdminDashboardRoute() {
  return <AdminDashboardClient />;
}
