import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import ProtectedRoute from "@/components/ProtectedRoute";
import AdminRoute from "@/components/AdminRoute";
import Index from "./pages/Index";
import ResetPassword from "./pages/ResetPassword";
import FeedVisits from "./pages/feed/FeedVisits";
import FeedInvites from "./pages/feed/FeedInvites";
import Invite from "./pages/Invite";
import Membership from "./pages/Membership";
import Legal from "./pages/Legal";
import Start from "./pages/Start";
import FeedWaitlist from "./pages/feed/FeedWaitlist";
import FeedLaunch from "./pages/feed/FeedLaunch";
import TrialBanner from "./components/TrialBanner";
import VisitTracker from "./components/VisitTracker";
import Auth from "./pages/Auth";
import Today from "./pages/Today";
import CheckIn from "./pages/CheckIn";
import Home from "./pages/Home";
import BottomNav from "./components/BottomNav";
import ContentLibrary from "./pages/ContentLibrary";
import Fuel from "./pages/Fuel";
import HowIEat from "./pages/HowIEat";
import FuelRecipes from "./pages/FuelRecipes";
import FuelRecipe from "./pages/FuelRecipe";
import FuelReview from "./pages/FuelReview";
import FeedRecipes from "./pages/feed/FeedRecipes";
import TheChain from "./pages/TheChain";
import Move from "./pages/Move";
import Onboarding from "./pages/Onboarding";
import Think from "./pages/Think";
import NotFound from "./pages/NotFound";
import FeedLibrary from "./pages/feed/FeedLibrary";
import FeedBlocks from "./pages/feed/FeedBlocks";
import FeedSettings from "./pages/feed/FeedSettings";
import BlockOverview from "./pages/BlockOverview";
import { Navigate } from "react-router-dom";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Navbar />
          <VisitTracker />
          <TrialBanner />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/welcome" element={<Index />} />
            <Route path="/today" element={<ProtectedRoute><Today /></ProtectedRoute>} />
            <Route path="/check-in" element={<ProtectedRoute><CheckIn /></ProtectedRoute>} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/invite/:code" element={<Invite />} />
            <Route path="/start" element={<Start />} />
            <Route path="/privacy" element={<Legal doc="privacy" />} />
            <Route path="/terms" element={<Legal doc="terms" />} />
            <Route path="/membership" element={<ProtectedRoute requireAccess={false}><Membership /></ProtectedRoute>} />
            <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
            <Route path="/fuel" element={<ProtectedRoute><Fuel /></ProtectedRoute>} />
            <Route path="/fuel/how-i-eat" element={<HowIEat />} />
            <Route path="/fuel/recipes" element={<ProtectedRoute><FuelRecipes /></ProtectedRoute>} />
            <Route path="/fuel/recipes/:id" element={<ProtectedRoute><FuelRecipe /></ProtectedRoute>} />
            <Route path="/fuel/review" element={<ProtectedRoute><FuelReview /></ProtectedRoute>} />
            <Route path="/fuel/what-i-eat" element={<Navigate to="/fuel/recipes" replace />} />
            <Route path="/move" element={<ProtectedRoute><Move /></ProtectedRoute>} />
            <Route path="/chain" element={<ProtectedRoute><TheChain /></ProtectedRoute>} />
            <Route path="/think" element={<ProtectedRoute><Think /></ProtectedRoute>} />
            <Route path="/weekly" element={<Navigate to="/check-in" replace />} />
            <Route path="/library" element={<ProtectedRoute><ContentLibrary /></ProtectedRoute>} />
            <Route path="/move/overview" element={<ProtectedRoute><BlockOverview /></ProtectedRoute>} />
            <Route path="/feed" element={<Navigate to="/feed/launch" replace />} />
            <Route path="/feed/library" element={<AdminRoute><FeedLibrary /></AdminRoute>} />
            <Route path="/feed/blocks" element={<AdminRoute><FeedBlocks /></AdminRoute>} />
            <Route path="/feed/invites" element={<AdminRoute><FeedInvites /></AdminRoute>} />
            <Route path="/feed/launch" element={<AdminRoute><FeedLaunch /></AdminRoute>} />
            <Route path="/feed/waitlist" element={<AdminRoute><FeedWaitlist /></AdminRoute>} />
            <Route path="/feed/visits" element={<AdminRoute><FeedVisits /></AdminRoute>} />
            <Route path="/feed/recipes" element={<AdminRoute><FeedRecipes /></AdminRoute>} />
            <Route path="/feed/settings" element={<AdminRoute><FeedSettings /></AdminRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <BottomNav />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
