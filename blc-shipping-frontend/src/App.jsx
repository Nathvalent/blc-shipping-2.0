import { BrowserRouter, Routes, Route } from "react-router-dom";
import AdminHome from "./pages/Admin/AdminHome";
import UserHome from "./pages/User/UserHome";
import "./App.css";
import Room from "./pages/Room";
import AdminCreateAdmin from "./pages/Admin/AdminCreateAdmin";
import AdminCreateUser from "./pages/Admin/AdminCreateUser";
import AdminLayout from "./pages/Admin/AdminLayout";
import UserLayout from "./pages/User/UserLayout";
import Simulation from "./pages/Simulation";
import AdminCreateCards from "./pages/Admin/AdminCreateCards";
import LandingPage from "./pages/LandingPage";
import Login from "./pages/Login";
import AdminDecks from "./pages/Admin/AdminDecks";
import RoomDetail from "./components/simulations/simulation_details/RoomDetail";
import AdminCreateLayouts from "./pages/Admin/AdminCreateLayouts";
import NotFound from "./pages/NotFound";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer } from "react-toastify";
import PreviousSimulations from "./components/users/PreviousSimulations";
import PreviousSimulationDetail from "./components/users/PreviousSimulationDetail";
import InteractiveTutorial from "./pages/InteractiveTutorial";
import ProtectedRoute from "./components/ProtectedRoute";

// FIX BUG #1 & #2: every authenticated route goes through <ProtectedRoute>,
// which waits for the auth check and enforces roles for admin pages.
const adminPage = (Page) => (
  <ProtectedRoute allowedRoles={["admin"]}>
    <AdminLayout>
      <Page />
    </AdminLayout>
  </ProtectedRoute>
);

const userPage = (Page) => (
  <ProtectedRoute>
    <UserLayout>
      <Page />
    </UserLayout>
  </ProtectedRoute>
);

const App = () => {
  return (
    <>
      <ToastContainer
        position="top-right"
        autoClose={2000}
        limit={2}
        newestOnTop
        closeOnClick
        pauseOnHover
        theme="light"
        toastStyle={{
          backgroundColor: "#ffffff",
          color: "#1f2937",
          borderRadius: "0.5rem",
          boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
          fontSize: "0.875rem",
          padding: "1rem",
        }}
      />

      <BrowserRouter>
        <Routes>
          {/* Other Routes */}
          <Route path="*" element={<NotFound />} />
          <Route path="/login" element={<Login />} />
          <Route path="/demo" element={<InteractiveTutorial />} />
          <Route
            path="/rooms/:roomId"
            element={
              <ProtectedRoute>
                <Room />
              </ProtectedRoute>
            }
          />
          <Route
            path="/simulation/:roomId"
            element={
              <ProtectedRoute>
                <Simulation />
              </ProtectedRoute>
            }
          />

          {/* User Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/user-home" element={userPage(UserHome)} />
          <Route path="/previous-simulations" element={userPage(PreviousSimulations)} />
          <Route path="/previous-simulations/:roomId/detail" element={userPage(PreviousSimulationDetail)} />

          {/* Admin Routes (admin only) */}
          <Route path="/admin-home" element={adminPage(AdminHome)} />
          <Route path="/admin-create-admin" element={adminPage(AdminCreateAdmin)} />
          <Route path="/admin-create-user" element={adminPage(AdminCreateUser)} />
          <Route path="/admin-create-sales-call-cards/:deckId" element={adminPage(AdminCreateCards)} />
          <Route path="/admin-decks" element={adminPage(AdminDecks)} />
          <Route path="/rooms/:roomId/detail" element={adminPage(RoomDetail)} />
          <Route path="/bay-layouts" element={adminPage(AdminCreateLayouts)} />
        </Routes>
      </BrowserRouter>
    </>
  );
};

export default App;
