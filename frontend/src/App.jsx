import { Navigate, Route, Routes } from 'react-router-dom';
import { GuestRoute, ProtectedRoute } from './components/RouteGuards';
import { AuthPage, CabinetPage, HomePage, MaterialPage, SandboxPage, TaskPage, TasksPage, TopicPage, TopicsPage } from './pages/Pages';

function protectedPage(Page) {
  return <ProtectedRoute><Page /></ProtectedRoute>;
}

export default function App() {
  return <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/login" element={<GuestRoute><AuthPage /></GuestRoute>} />
    <Route path="/register" element={<GuestRoute><AuthPage register /></GuestRoute>} />
    <Route path="/topics" element={protectedPage(TopicsPage)} />
    <Route path="/topics/:id" element={protectedPage(TopicPage)} />
    <Route path="/materials/:id" element={protectedPage(MaterialPage)} />
    <Route path="/tasks" element={protectedPage(TasksPage)} />
    <Route path="/tasks/:id" element={protectedPage(TaskPage)} />
    <Route path="/sandbox" element={protectedPage(SandboxPage)} />
    <Route path="/cabinet/:section" element={protectedPage(CabinetPage)} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}
