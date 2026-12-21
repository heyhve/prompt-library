import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { Community } from '@/pages/Community';
import Navigation from '@/components/Navigation';
import { lazy, Suspense, useEffect } from 'react';

const Home = lazy(() => import('@/pages/Home').then(m => ({ default: m.Home })));
const MyRecipes = lazy(() => import('@/pages/MyRecipes').then(m => ({ default: m.MyRecipes })));
const RecipeDetail = lazy(() => import('@/pages/RecipeDetail').then(m => ({ default: m.RecipeDetail })));
const CreatePrompt = lazy(() => import('@/pages/CreatePrompt').then(m => ({ default: m.CreatePrompt })));
const EditPrompt = lazy(() => import('@/pages/EditPrompt').then(m => ({ default: m.EditPrompt })));
const Profile = lazy(() => import('@/pages/Profile').then(m => ({ default: m.Profile })));
const Login = lazy(() => import('@/pages/Login').then(m => ({ default: m.Login })));
const Admin = lazy(() => import('@/pages/Admin'));
const PromptDetail = lazy(() => import('@/pages/PromptDetail'));
const About = lazy(() => import('@/pages/CompanyPages').then(m => ({ default: m.About })));
const TermsOfService = lazy(() => import('@/pages/CompanyPages').then(m => ({ default: m.TermsOfService })));
const TermsOfUse = lazy(() => import('@/pages/CompanyPages').then(m => ({ default: m.TermsOfUse })));

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  
  if (!user) {
    return <Navigate to="/" replace />;
  }
  
  return children;
}

function App() {
  useEffect(() => {
    if (!import.meta.env.VITE_POSTHOG_KEY) return;
    const loadAnalytics = () => import('@/lib/posthog');
    const onBackOrForward = () => void loadAnalytics().then(({ default: posthog }) => posthog.capture('$pageview'));
    window.addEventListener('popstate', onBackOrForward);
    if (document.readyState === 'complete') void loadAnalytics();
    else window.addEventListener('load', loadAnalytics);
    return () => {
      window.removeEventListener('load', loadAnalytics);
      window.removeEventListener('popstate', onBackOrForward);
    };
  }, []);

  return (
    <div className="font-sans min-h-screen flex flex-col">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider>
            <Router>
              <div className="flex flex-col min-h-screen">
                <Navigation />
                <main className="flex-1 bg-paper-50 sm:ml-[200px]">
                  <Suspense fallback={<p role="status" className="p-6">Loading…</p>}>
                  <Routes>
                    <Route path="/" element={<Community />} />
                    <Route path="/community" element={<Community />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/library" element={<MyRecipes />} />
                    <Route path="/legacy-library" element={<Home />} />
                    <Route path="/recipe/:id" element={<RecipeDetail />} />
                    <Route path="/prompt/:id" element={<PromptDetail />} />
                    <Route path="/create" element={<CreatePrompt />} />
                    <Route 
                      path="/edit/:id" 
                      element={
                        <ProtectedRoute>
                          <EditPrompt />
                        </ProtectedRoute>
                      } 
                    />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/terms-of-service" element={<TermsOfService />} />
                    <Route path="/terms-of-use" element={<TermsOfUse />} />
                  </Routes>
                  </Suspense>
                </main>
              </div>
              <Toaster />
            </Router>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </div>
  );
}

export default App;
