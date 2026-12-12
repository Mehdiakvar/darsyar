// مسیرها و چیدمان اصلی
import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context.jsx';
import { Header, BottomNav, Splash } from './components.jsx';
import AuthPage from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Courses, { CourseDetail } from './pages/Courses.jsx';
import Workspace from './pages/Workspace.jsx';
import Flashcards from './pages/Flashcards.jsx';
import BlankSheet from './pages/BlankSheet.jsx';
import Shop from './pages/Shop.jsx';

function Private({ children }) {
  const { ready, user } = useAuth();
  const loc = useLocation();
  if (!ready) return <Splash />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return children;
}

function PublicOnly({ children }) {
  const { ready, user } = useAuth();
  if (!ready) return <Splash />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

function Layout({ children }) {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 md:px-5 py-4 pb-24 md:pb-10">{children}</main>
      <BottomNav />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <AuthPage mode="login" />
          </PublicOnly>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnly>
            <AuthPage mode="register" />
          </PublicOnly>
        }
      />
      <Route
        path="/"
        element={
          <Private>
            <Layout>
              <Dashboard />
            </Layout>
          </Private>
        }
      />
      <Route
        path="/courses"
        element={
          <Private>
            <Layout>
              <Courses />
            </Layout>
          </Private>
        }
      />
      <Route
        path="/courses/:id"
        element={
          <Private>
            <Layout>
              <CourseDetail />
            </Layout>
          </Private>
        }
      />
      <Route
        path="/study/:docId"
        element={
          <Private>
            <Layout>
              <Workspace />
            </Layout>
          </Private>
        }
      />
      <Route
        path="/flashcards"
        element={
          <Private>
            <Layout>
              <Flashcards />
            </Layout>
          </Private>
        }
      />
      <Route
        path="/blank-sheet"
        element={
          <Private>
            <Layout>
              <BlankSheet />
            </Layout>
          </Private>
        }
      />
      <Route
        path="/blank-sheet/:chapterId"
        element={
          <Private>
            <Layout>
              <BlankSheet run />
            </Layout>
          </Private>
        }
      />
      <Route
        path="/shop"
        element={
          <Private>
            <Layout>
              <Shop />
            </Layout>
          </Private>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
