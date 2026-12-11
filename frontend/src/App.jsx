import { Route, Routes } from 'react-router-dom';
import { AdminRoute, GuestRoute, ProtectedRoute } from './components/RouteGuards';
import { AdminPage, AuthPage, CabinetPage, HomePage, MaterialPage, SandboxPage, StatusPage, TaskPage, TasksPage, TopicPage, TopicsPage } from './pages/Pages';

function protectedPage(Page) {
  return <ProtectedRoute><Page /></ProtectedRoute>;
}

function adminPage(section) {
  return <AdminRoute><AdminPage section={section} /></AdminRoute>;
}

export default function App() {
  return <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/login" element={<GuestRoute><AuthPage /></GuestRoute>} />
    <Route path="/register" element={<GuestRoute><AuthPage register /></GuestRoute>} />
    <Route path="/topics" element={protectedPage(TopicsPage)} />
    <Route path="/topics/:id" element={protectedPage(TopicPage)} />
    <Route path="/materials/:id" element={<MaterialPage />} />
    <Route path="/tasks" element={protectedPage(TasksPage)} />
    <Route path="/tasks/:id" element={protectedPage(TaskPage)} />
    <Route path="/sandbox" element={protectedPage(SandboxPage)} />
    <Route path="/cabinet/:section" element={protectedPage(CabinetPage)} />
    <Route path="/admin/users" element={adminPage('users')} />
    <Route path="/admin/topics" element={adminPage('topics')} />
    <Route path="/admin/materials" element={adminPage('materials')} />
    <Route path="/admin/tasks" element={adminPage('tasks')} />
    <Route path="/admin/datasets" element={adminPage('datasets')} />
    <Route path="/admin/stats" element={adminPage('stats')} />
    <Route path="/403" element={<StatusPage forbidden />} />
    <Route path="*" element={<StatusPage />} />
  </Routes>;
}
